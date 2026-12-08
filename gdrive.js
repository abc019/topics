// 구글 드라이브 연동 모듈 (기존 app.js 수정 없이 동작하도록 분리)
const GDRIVE_CONFIG = {
  clientId: '1068338595996-ru51r5j8fa5uts61chcpch8sg2lr5bn7.apps.googleusercontent.com', // 예: '1234567890-xxxx.apps.googleusercontent.com'
  scope: 'https://www.googleapis.com/auth/drive.file',
  fileName: 'my-pastel-note-data.json'
};

let gdriveAccessToken = null;
let gdriveFileId = null;
let tokenClient = null;
let saveDebounceTimer = null;

function initGoogleDrive() {
  if (!window.google || !google.accounts || !google.accounts.oauth2) {
    return;
  }
  if (!GDRIVE_CONFIG.clientId || GDRIVE_CONFIG.clientId === 'YOUR_GOOGLE_CLIENT_ID') {
    updateDriveStatus('클라이언트 ID 미설정');
    return;
  }

  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: GDRIVE_CONFIG.clientId,
    scope: GDRIVE_CONFIG.scope,
    callback: async (tokenResponse) => {
      if (tokenResponse && tokenResponse.access_token) {
        gdriveAccessToken = tokenResponse.access_token;
        updateDriveStatus('드라이브 연결됨');
        await loadFromGoogleDrive();
      } else {
        updateDriveStatus('로그인 취소됨');
      }
    }
  });
}

function connectGoogleDrive() {
  if (!tokenClient) {
    initGoogleDrive();
  }
  if (!tokenClient) {
    alert('Google Cloud 클라이언트 ID를 gdrive.js에 먼저 입력해주세요!');
    return;
  }
  tokenClient.requestAccessToken({ prompt: 'consent' });
}

function updateDriveStatus(text) {
  const statusEl = document.getElementById('gdrive-status');
  const btnEl = document.getElementById('gdrive-connect-btn');
  if (statusEl) statusEl.textContent = text;
  if (btnEl && gdriveAccessToken) {
    btnEl.textContent = '드라이브 동기화 중';
  }
}

async function findDriveFileId() {
  const query = encodeURIComponent(
    `name = '${GDRIVE_CONFIG.fileName}' and mimeType = 'application/json' and trashed = false`
  );
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)`, {
    headers: { Authorization: `Bearer ${gdriveAccessToken}` }
  });
  if (!res.ok) throw new Error('드라이브 파일 검색 실패');
  const data = await res.json();
  return data.files && data.files.length > 0 ? data.files[0].id : null;
}

async function loadFromGoogleDrive() {
  try {
    updateDriveStatus('불러오는 중...');
    gdriveFileId = await findDriveFileId();

    if (!gdriveFileId) {
      // 드라이브에 파일이 아직 없으면 현재 localStorage 데이터를 새 파일로 생성
      await uploadToGoogleDrive(appData);
      updateDriveStatus('드라이브에 새 파일 생성됨');
      return;
    }

    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${gdriveFileId}?alt=media`, {
      headers: { Authorization: `Bearer ${gdriveAccessToken}` }
    });
    if (!res.ok) throw new Error('드라이브 파일 읽기 실패');

    const cloudData = await res.json();
    if (cloudData && typeof cloudData === 'object') {
      appData = {
        scripture: Array.isArray(cloudData.scripture) ? cloudData.scripture : [],
        topic: Array.isArray(cloudData.topic) ? cloudData.topic : [],
        question: Array.isArray(cloudData.question) ? cloudData.question : []
      };
      localStorage.setItem('myPastelNoteApp', JSON.stringify(appData));
      if (typeof renderView === 'function') {
        renderView();
      }
      updateDriveStatus('드라이브 동기화 완료');
    }
  } catch (err) {
    console.error(err);
    updateDriveStatus('불러오기 오류');
  }
}

async function uploadToGoogleDrive(dataToSave) {
  const metadata = {
    name: GDRIVE_CONFIG.fileName,
    mimeType: 'application/json'
  };
  const jsonBlob = new Blob([JSON.stringify(dataToSave, null, 2)], { type: 'application/json' });

  if (!gdriveFileId) {
    gdriveFileId = await findDriveFileId();
  }

  // 기존 파일이 없으면 생성(POST), 있으면 내용 덮어쓰기(PATCH)
  if (!gdriveFileId) {
    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
    form.append('file', jsonBlob);

    const createRes = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${gdriveAccessToken}` },
        body: form
      }
    );
    if (!createRes.ok) throw new Error('드라이브 파일 생성 실패');
    const created = await createRes.json();
    gdriveFileId = created.id;
  } else {
    const updateRes = await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${gdriveFileId}?uploadType=media`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${gdriveAccessToken}`,
          'Content-Type': 'application/json'
        },
        body: jsonBlob
      }
    );
    if (!updateRes.ok) throw new Error('드라이브 파일 저장 실패');
  }
}

// app.js의 saveData()에서 호출되는 자동 저장 함수 (연속 클릭 시 0.6초 묶어서 저장)
window.syncToGoogleDrive = function () {
  if (!gdriveAccessToken) return;
  clearTimeout(saveDebounceTimer);
  updateDriveStatus('저장 대기 중...');
  saveDebounceTimer = setTimeout(async () => {
    try {
      await uploadToGoogleDrive(appData);
      updateDriveStatus('드라이브 저장됨');
    } catch (err) {
      console.error(err);
      updateDriveStatus('저장 오류');
    }
  }, 600);
};

window.addEventListener('load', () => {
  initGoogleDrive();
});
