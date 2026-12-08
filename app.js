// 앱의 전체 데이터 구조 (브라우저 localStorage에 자동 저장)
let appData = JSON.parse(localStorage.getItem('myPastelNoteApp')) || {
  scripture: [], // 예: [{ id: 1, name: '마음이 따뜻해지는 성구', notes: [{ id: 101, title: '...', content: '...' }] }]
  topic: [],
  question: []
};

// 현재 사용자가 보고 있는 위치 상태
let currentState = {
  step: 'home',         // 'home' | 'subcategories' | 'notes'
  categoryKey: null,    // 'scripture' | 'topic' | 'question'
  categoryName: '',     // '성구' | '대화 주제' | '좋은 질문과 예'
  subId: null,          // 선택된 소분류 버튼 ID
  subName: ''           // 선택된 소분류 버튼 이름
};

// 데이터 저장 헬퍼 함수
function saveData() {
  localStorage.setItem('myPastelNoteApp', JSON.stringify(appData));
  if (window.syncToGoogleDrive) {
    window.syncToGoogleDrive();
  }
}

// 화면 전환 렌더링 함수
function renderView() {
  document.querySelectorAll('.view').forEach(el => el.classList.remove('active'));
  
  const backBtn = document.getElementById('back-btn');
  const pageTitle = document.getElementById('page-title');

  if (currentState.step === 'home') {
    document.getElementById('view-home').classList.add('active');
    backBtn.classList.add('hidden');
    pageTitle.textContent = '나의 봉사';
  } 
  else if (currentState.step === 'subcategories') {
    document.getElementById('view-subcategories').classList.add('active');
    backBtn.classList.remove('hidden');
    pageTitle.textContent = currentState.categoryName;
    renderSubCategories();
  } 
  else if (currentState.step === 'notes') {
    document.getElementById('view-notes').classList.add('active');
    backBtn.classList.remove('hidden');
    pageTitle.textContent = currentState.subName;
    renderNotes();
  }
}

// 1단계 -> 2단계 이동
function openCategory(key, name) {
  currentState.step = 'subcategories';
  currentState.categoryKey = key;
  currentState.categoryName = name;

  // 대분류에 따라 소분류 입력칸 안내 문구 변경
  const subInput = document.getElementById('new-sub-input');
  if (key === 'scripture') {
    subInput.placeholder = '새 항목 입력';
  } else if (key === 'topic') {
    subInput.placeholder = '새 항목 입력';
  } else if (key === 'question') {
    subInput.placeholder = '새 항목 입력';
  }

  renderView();
}

// 2단계 -> 3단계 이동
function openSubCategory(subId, subName) {
  currentState.step = 'notes';
  currentState.subId = subId;
  currentState.subName = subName;

  // 대분류에 따라 메모 제목 입력칸 안내 문구 변경
  const titleInput = document.getElementById('note-title-input');
  if (currentState.categoryKey === 'scripture') {
    titleInput.placeholder = '성구를 입력하세요 (예: 요한복음 3:16)';
  } else if (currentState.categoryKey === 'topic') {
    titleInput.placeholder = '제목을 입력하세요';
  } else if (currentState.categoryKey === 'question') {
    titleInput.placeholder = '제목을 입력하세요';
  }

  renderView();
}

// 뒤로가기 버튼 동작
function goBack() {
  if (currentState.step === 'notes') {
    currentState.step = 'subcategories';
    currentState.subId = null;
    currentState.subName = '';
  } else if (currentState.step === 'subcategories') {
    currentState.step = 'home';
    currentState.categoryKey = null;
    currentState.categoryName = '';
  }
  renderView();
}

// [2단계 기능] 새 버튼 생성
function addSubCategory() {
  const input = document.getElementById('new-sub-input');
  const name = input.value.trim();
  
  if (!name) {
    alert('항목 이름을 입력해주세요!');
    return;
  }

  const newSub = {
    id: Date.now(),
    name: name,
    notes: []
  };

  appData[currentState.categoryKey].push(newSub);
  saveData();
  input.value = '';
  renderSubCategories();
}

// [2단계 기능] 버튼 이름 수정
function editSubCategory(subId) {
  const target = appData[currentState.categoryKey].find(item => item.id === subId);
  if (!target) return;

  const updatedName = prompt('새 항목 이름을 입력하세요:', target.name);
  if (updatedName === null) return;

  const trimmed = updatedName.trim();
  if (!trimmed) {
    alert('항목 이름은 비워둘 수 없습니다!');
    return;
  }

  target.name = trimmed;
  saveData();
  renderSubCategories();
}

// [2단계 기능] 버튼 삭제
function deleteSubCategory(subId) {
  if (!confirm('이 항목과 안에 기록된 메모가 모두 삭제됩니다. 삭제할까요?')) return;
  
  appData[currentState.categoryKey] = appData[currentState.categoryKey].filter(item => item.id !== subId);
  saveData();
  renderSubCategories();
}

// [2단계 화면 그리기]
function renderSubCategories() {
  const listEl = document.getElementById('sub-list');
  const items = appData[currentState.categoryKey];

  if (items.length === 0) {
    listEl.innerHTML = `<p class="empty-msg">아직 생성된 항목이 없습니다.<br>위 입력칸에 이름을 적고 버튼을 만들어보세요!</p>`;
    return;
  }

  listEl.innerHTML = items.map(item => `
    <div class="sub-item-wrapper">
      <button class="sub-btn" onclick="openSubCategory(${item.id}, '${item.name.replace(/'/g, "\\'")}')">
        ${item.name} <span style="font-size:0.85rem; opacity:0.7;">(${item.notes.length})</span>
      </button>
      <div class="btn-group">
        <button class="edit-btn" onclick="editSubCategory(${item.id})">수정</button>
        <button class="delete-btn" onclick="deleteSubCategory(${item.id})">삭제</button>
      </div>
    </div>
  `).join('');
}

// [3단계 기능] 한 개씩 메모 저장
function addNote() {
  const titleInput = document.getElementById('note-title-input');
  const contentInput = document.getElementById('note-content-input');
  
  const title = titleInput.value.trim();
  const content = contentInput.value.trim();

  if (!title || !content) {
    alert('제목과 내용을 모두 입력해주세요!');
    return;
  }

  const subCategory = appData[currentState.categoryKey].find(item => item.id === currentState.subId);
  if (!subCategory) return;

  subCategory.notes.unshift({
    id: Date.now(),
    title: title,
    content: content
  });

  saveData();
  titleInput.value = '';
  contentInput.value = '';
  renderNotes();
}

// [3단계 기능] 메모 수정
function editNote(noteId) {
  const subCategory = appData[currentState.categoryKey].find(item => item.id === currentState.subId);
  if (!subCategory) return;

  const targetNote = subCategory.notes.find(note => note.id === noteId);
  if (!targetNote) return;

  const updatedTitle = prompt('제목을 수정하세요:', targetNote.title);
  if (updatedTitle === null) return;

  const trimmedTitle = updatedTitle.trim();
  if (!trimmedTitle) {
    alert('제목은 비워둘 수 없습니다!');
    return;
  }

  const updatedContent = prompt('내용을 수정하세요:', targetNote.content);
  if (updatedContent === null) return;

  const trimmedContent = updatedContent.trim();
  if (!trimmedContent) {
    alert('내용은 비워둘 수 없습니다!');
    return;
  }

  targetNote.title = trimmedTitle;
  targetNote.content = trimmedContent;
  saveData();
  renderNotes();
}

// [3단계 기능] 메모 삭제
function deleteNote(noteId) {
  if (!confirm('이 기록을 삭제할까요?')) return;
  
  const subCategory = appData[currentState.categoryKey].find(item => item.id === currentState.subId);
  if (!subCategory) return;

  subCategory.notes = subCategory.notes.filter(note => note.id !== noteId);
  saveData();
  renderNotes();
}

// [3단계 화면 그리기]
function renderNotes() {
  const listEl = document.getElementById('note-list');
  const subCategory = appData[currentState.categoryKey].find(item => item.id === currentState.subId);
  
  if (!subCategory || subCategory.notes.length === 0) {
    listEl.innerHTML = `<p class="empty-msg">아직 기록된 내용이 없습니다.<br>위 칸에 제목과 내용을 입력해 첫 기록을 남겨보세요!</p>`;
    return;
  }

  listEl.innerHTML = subCategory.notes.map(note => `
    <div class="note-card">
      <div class="note-card-header">
        <span class="note-card-title">${note.title}</span>
        <div class="btn-group">
          <button class="edit-btn small" onclick="editNote(${note.id})">수정</button>
          <button class="delete-btn" style="padding: 4px 8px; font-size: 0.75rem;" onclick="deleteNote(${note.id})">삭제</button>
        </div>
      </div>
      <div class="note-card-content">${note.content}</div>
    </div>
  `).join('');
}

// 앱 시작 시 초기 화면 렌더링
renderView();
