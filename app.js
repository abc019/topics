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

// 길게 누르기 순서 변경 상태
const LONG_PRESS_MS = 350;
let longPressTimer = null;
let pointerStartX = 0;
let pointerStartY = 0;
let activeDrag = null; // { type: 'sub' | 'note', fromIndex: number, currentIndex: number, sourceEl: HTMLElement }
let suppressNextClick = false;

// 길게 누르기 드래그용 스타일 주입
(function injectReorderStyles() {
  if (document.getElementById('long-press-reorder-style')) return;
  const style = document.createElement('style');
  style.id = 'long-press-reorder-style';
  style.textContent = `
    .reorder-hint {
      font-size: 0.78rem;
      color: #64748b;
      margin: 0 0 10px 0;
      padding: 6px 10px;
      background: #f8fafc;
      border-radius: 8px;
      border: 1px dashed #cbd5e1;
    }
    .long-press-ready {
      transform: scale(1.02);
      box-shadow: 0 10px 22px rgba(15, 23, 42, 0.16) !important;
      z-index: 20;
      position: relative;
      outline: 2px solid #6366f1;
      touch-action: none;
      user-select: none;
      -webkit-user-select: none;
    }
    .drag-target-above {
      border-top: 3px solid #6366f1 !important;
    }
    .drag-target-below {
      border-bottom: 3px solid #6366f1 !important;
    }
    body.is-reordering-active {
      overflow: hidden;
      touch-action: none;
      user-select: none;
      -webkit-user-select: none;
    }
  `;
  document.head.appendChild(style);
})();

// 데이터 저장 헬퍼 함수
function saveData() {
  localStorage.setItem('myPastelNoteApp', JSON.stringify(appData));
  if (window.syncToGoogleDrive) {
    window.syncToGoogleDrive();
  }
}

// 화면 전환 렌더링 함수
function renderView() {
  cancelLongPress();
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

  const subInput = document.getElementById('new-sub-input');
  if (subInput) {
    subInput.placeholder = '새 항목 입력';
  }

  renderView();
}

// 2단계 -> 3단계 이동
function openSubCategory(subId, subName) {
  if (suppressNextClick) {
    suppressNextClick = false;
    return;
  }
  currentState.step = 'notes';
  currentState.subId = subId;
  currentState.subName = subName;

  const titleInput = document.getElementById('note-title-input');
  if (titleInput) {
    if (currentState.categoryKey === 'scripture') {
      titleInput.placeholder = '성구를 입력하세요 (예: 요한복음 3:16)';
    } else {
      titleInput.placeholder = '제목을 입력하세요';
    }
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
  editingNoteId = null;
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
  const items = appData[currentState.categoryKey] || [];

  if (items.length === 0) {
    listEl.innerHTML = `<p class="empty-msg">아직 생성된 항목이 없습니다.<br>위 입력칸에 이름을 적고 버튼을 만들어보세요!</p>`;
    return;
  }

  const hintHtml = items.length >= 2
    ? `<p class="reorder-hint">💡 항목을 길게 누른 뒤 위아래로 끌어 순서를 바꿀 수 있어요.</p>`
    : '';

  listEl.innerHTML = hintHtml + items.map((item, idx) => `
    <div class="sub-item-wrapper reorderable-item" data-reorder-type="sub" data-index="${idx}">
      <button type="button" class="sub-btn" data-sub-id="${item.id}" data-sub-name="${escapeAttr(item.name)}">
        ${escapeHtml(item.name)} <span style="font-size:0.85rem; opacity:0.7;">(${item.notes.length})</span>
      </button>
      <div class="btn-group">
        <button type="button" class="edit-btn" onclick="editSubCategory(${item.id})">수정</button>
        <button type="button" class="delete-btn" onclick="deleteSubCategory(${item.id})">삭제</button>
      </div>
    </div>
  `).join('');

  bindSubCategoryClicks(listEl);
  bindLongPressEvents(listEl, 'sub');
}

function bindSubCategoryClicks(containerEl) {
  containerEl.querySelectorAll('.sub-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      if (suppressNextClick || activeDrag) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const subId = Number(btn.dataset.subId);
      const subName = btn.dataset.subName || '';
      openSubCategory(subId, subName);
    });
  });
}

// [3단계 기능] 한 개씩 메모 저장 (새 기록이 맨 위로 추가됨)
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
// 현재 수정 중인 메모 ID (null이면 일반 보기 상태)
let editingNoteId = null;

// [3단계 기능] 메모 수정 모드 열기
function editNote(noteId) {
  editingNoteId = noteId;
  renderNotes();
}

// [3단계 기능] 메모 수정 취소
function cancelEditNote() {
  editingNoteId = null;
  renderNotes();
}

// [3단계 기능] 메모 수정 저장
function saveEditedNote(noteId) {
  const subCategory = appData[currentState.categoryKey].find(item => item.id === currentState.subId);
  if (!subCategory) return;

  const targetNote = subCategory.notes.find(note => note.id === noteId);
  if (!targetNote) return;

  const titleEl = document.getElementById(`edit-note-title-${noteId}`);
  const contentEl = document.getElementById(`edit-note-content-${noteId}`);
  if (!titleEl || !contentEl) return;

  const trimmedTitle = titleEl.value.trim();
  const trimmedContent = contentEl.value.trim();

  if (!trimmedTitle || !trimmedContent) {
    alert('제목과 내용을 모두 입력해주세요!');
    return;
  }

  targetNote.title = trimmedTitle;
  targetNote.content = trimmedContent;
  editingNoteId = null;
  saveData();
  renderNotes();
}

// [3단계 기능] 메모 삭제
function deleteNote(noteId) {
  if (!confirm('이 기록을 삭제할까요?')) return;

  const subCategory = appData[currentState.categoryKey].find(item => item.id === currentState.subId);
  if (!subCategory) return;

  if (editingNoteId === noteId) {
    editingNoteId = null;
  }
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

  const hintHtml = subCategory.notes.length >= 2
    ? `<p class="reorder-hint">💡 기록 카드를 길게 누른 뒤 위아래로 끌어 순서를 바꿀 수 있어요.</p>`
    : '';

  listEl.innerHTML = hintHtml + subCategory.notes.map((note, idx) => {
    // 수정 중인 카드는 원래 제목/내용 입력칸 형태로 표시
    if (editingNoteId === note.id) {
      return `
        <div class="note-card" data-index="${idx}">
          <input
            type="text"
            id="edit-note-title-${note.id}"
            value="${escapeAttr(note.title)}"
            placeholder="제목을 입력하세요"
            style="width: 100%; box-sizing: border-box; margin-bottom: 8px; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 10px; font-size: 0.95rem; font-family: inherit;"
          />
          <textarea
            id="edit-note-content-${note.id}"
            rows="4"
            placeholder="내용을 입력하세요"
            style="width: 100%; box-sizing: border-box; margin-bottom: 10px; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 10px; font-size: 0.92rem; font-family: inherit; resize: vertical; line-height: 1.5;"
          >${escapeHtml(note.content)}</textarea>
          <div class="btn-group" style="justify-content: flex-end;">
            <button type="button" class="edit-btn small" onclick="saveEditedNote(${note.id})">저장</button>
            <button type="button" class="delete-btn" style="padding: 4px 10px; font-size: 0.78rem;" onclick="cancelEditNote()">취소</button>
          </div>
        </div>
      `;
    }

    // 일반 보기 카드
    return `
      <div class="note-card reorderable-item" data-reorder-type="note" data-index="${idx}">
        <div class="note-card-header">
          <span class="note-card-title">${escapeHtml(note.title)}</span>
          <div class="btn-group">
            <button type="button" class="edit-btn small" onclick="editNote(${note.id})">수정</button>
            <button type="button" class="delete-btn" style="padding: 4px 8px; font-size: 0.75rem;" onclick="deleteNote(${note.id})">삭제</button>
          </div>
        </div>
        <div class="note-card-content">${formatContentWithLinks(note.content)}</div>
      </div>
    `;
  }).join('');

  bindLongPressEvents(listEl, 'note');
}
// ==========================================
// 길게 눌러 순서 변경 (터치 + 마우스 동시 지원)
// ==========================================
let dragStartX = 0;
let dragStartY = 0;
let dragCandidateEl = null;
let dragCandidateType = null;
let dragCandidateIndex = null;

function cancelLongPress() {
  if (longPressTimer) {
    clearTimeout(longPressTimer);
    longPressTimer = null;
  }
  dragCandidateEl = null;
  dragCandidateType = null;
  dragCandidateIndex = null;
}

function clearDropIndicators() {
  document.querySelectorAll('.drag-target-above, .drag-target-below').forEach(el => {
    el.classList.remove('drag-target-above', 'drag-target-below');
  });
}

function beginPressCandidate(e, itemEl, type) {
  if (e.target.closest('.edit-btn, .delete-btn')) return;

  const fromIndex = Number(itemEl.dataset.index);
  if (Number.isNaN(fromIndex)) return;

  const point = e.touches && e.touches[0] ? e.touches[0] : e;
  dragStartX = point.clientX;
  dragStartY = point.clientY;
  dragCandidateEl = itemEl;
  dragCandidateType = type;
  dragCandidateIndex = fromIndex;

  if (longPressTimer) {
    clearTimeout(longPressTimer);
  }

  longPressTimer = setTimeout(() => {
    if (!dragCandidateEl) return;
    activateLongPressDrag(dragCandidateType, dragCandidateIndex, dragCandidateEl, dragStartX, dragStartY);
  }, LONG_PRESS_MS);
}

function movePressCandidate(e) {
  if (activeDrag) return;
  if (!longPressTimer || !dragCandidateEl) return;

  const point = e.touches && e.touches[0] ? e.touches[0] : e;
  const moveX = Math.abs(point.clientX - dragStartX);
  const moveY = Math.abs(point.clientY - dragStartY);

  if (moveX > 12 || moveY > 12) {
    cancelLongPress();
  }
}

function bindLongPressEvents(containerEl, type) {
  const items = containerEl.querySelectorAll(`.reorderable-item[data-reorder-type="${type}"]`);
  items.forEach(itemEl => {
    itemEl.addEventListener('contextmenu', (e) => {
      if (!e.target.closest('button')) {
        e.preventDefault();
      }
    });

    // 모바일 터치
    itemEl.addEventListener('touchstart', (e) => {
      beginPressCandidate(e, itemEl, type);
    }, { passive: true });

    itemEl.addEventListener('touchmove', (e) => {
      movePressCandidate(e);
    }, { passive: true });

    itemEl.addEventListener('touchend', () => {
      if (!activeDrag) cancelLongPress();
    });

    itemEl.addEventListener('touchcancel', () => {
      if (!activeDrag) cancelLongPress();
    });

    // PC 마우스
    itemEl.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      beginPressCandidate(e, itemEl, type);
    });

    itemEl.addEventListener('mousemove', (e) => {
      movePressCandidate(e);
    });

    itemEl.addEventListener('mouseup', () => {
      if (!activeDrag) cancelLongPress();
    });
  });
}

function activateLongPressDrag(type, fromIndex, sourceEl, startX, startY) {
  longPressTimer = null;
  suppressNextClick = true;

  if (navigator.vibrate) {
    try { navigator.vibrate(25); } catch (_) {}
  }

  document.body.classList.add('is-reordering-active');
  sourceEl.classList.add('long-press-ready');

  activeDrag = {
    type,
    fromIndex,
    targetIndex: fromIndex,
    placeAfter: false,
    sourceEl,
    lastX: startX,
    lastY: startY
  };

  window.addEventListener('touchmove', handleActiveDragMove, { passive: false });
  window.addEventListener('touchend', handleActiveDragEnd, { once: true });
  window.addEventListener('touchcancel', handleActiveDragEnd, { once: true });

  window.addEventListener('mousemove', handleActiveDragMove, { passive: false });
  window.addEventListener('mouseup', handleActiveDragEnd, { once: true });
}

function handleActiveDragMove(e) {
  if (!activeDrag) return;
  if (e.cancelable) e.preventDefault();

  const point = e.touches && e.touches[0]
    ? e.touches[0]
    : (e.changedTouches && e.changedTouches[0] ? e.changedTouches[0] : e);

  if (typeof point.clientX !== 'number' || typeof point.clientY !== 'number') return;

  activeDrag.lastX = point.clientX;
  activeDrag.lastY = point.clientY;
  updateDropTargetAt(point.clientX, point.clientY);
}

function updateDropTargetAt(x, y) {
  if (!activeDrag) return;
  clearDropIndicators();

  const elements = document.elementsFromPoint(x, y);
  const candidateEl = elements
    .map(el => el.closest(`.reorderable-item[data-reorder-type="${activeDrag.type}"]`))
    .find(Boolean);

  if (!candidateEl) return;

  const candidateIdx = Number(candidateEl.dataset.index);
  if (Number.isNaN(candidateIdx)) return;

  const rect = candidateEl.getBoundingClientRect();
  const isLowerHalf = y > rect.top + rect.height / 2;

  activeDrag.targetIndex = candidateIdx;
  activeDrag.placeAfter = isLowerHalf;

  if (candidateIdx !== activeDrag.fromIndex) {
    candidateEl.classList.add(isLowerHalf ? 'drag-target-below' : 'drag-target-above');
  }
}

function handleActiveDragEnd(e) {
  window.removeEventListener('touchmove', handleActiveDragMove);
  window.removeEventListener('mousemove', handleActiveDragMove);
  clearDropIndicators();
  document.body.classList.remove('is-reordering-active');

  if (!activeDrag) return;

  const point = e && e.changedTouches && e.changedTouches[0]
    ? e.changedTouches[0]
    : (e && typeof e.clientX === 'number' && e.clientX ? e : null);

  const endX = point ? point.clientX : activeDrag.lastX;
  const endY = point ? point.clientY : activeDrag.lastY;
  updateDropTargetAt(endX, endY);
  clearDropIndicators();

  const { type, fromIndex, targetIndex, placeAfter, sourceEl } = activeDrag;
  sourceEl.classList.remove('long-press-ready');
  activeDrag = null;

  let insertIndex = targetIndex + (placeAfter ? 1 : 0);
  if (fromIndex < insertIndex) {
    insertIndex -= 1;
  }

  if (insertIndex !== fromIndex) {
    applyReorder(type, fromIndex, insertIndex);
  }

  setTimeout(() => {
    suppressNextClick = false;
  }, 80);
}

function applyReorder(type, fromIndex, toIndex) {
  if (type === 'sub') {
    const list = appData[currentState.categoryKey];
    if (!Array.isArray(list) || fromIndex < 0 || fromIndex >= list.length || toIndex < 0 || toIndex >= list.length) {
      return;
    }
    const [moved] = list.splice(fromIndex, 1);
    list.splice(toIndex, 0, moved);
    saveData();
    renderSubCategories();
  } else if (type === 'note') {
    const subCategory = appData[currentState.categoryKey]?.find(item => item.id === currentState.subId);
    if (!subCategory || !Array.isArray(subCategory.notes)) return;
    const notes = subCategory.notes;
    if (fromIndex < 0 || fromIndex >= notes.length || toIndex < 0 || toIndex >= notes.length) {
      return;
    }
    const [moved] = notes.splice(fromIndex, 1);
    notes.splice(toIndex, 0, moved);
    saveData();
    renderNotes();
  }
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/[&<>"']/g, (m) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[m]));
}

// 내용 중 http://, https:// 주소를 클릭 가능한 링크로 변환 (HTML 이스케이프 선적용으로 안전 유지)
function formatContentWithLinks(str) {
  if (!str) return '';
  const escaped = escapeHtml(String(str));
  return escaped.replace(/(https?:\/\/[^\s<]+)/g, (url) => {
    // 문장 끝 마침표·쉼표·괄호 등이 URL에 붙는 경우 분리
    const match = url.match(/^(https?:\/\/[^\s<]+?)([.,!?;:)\]]*)$/);
    const cleanUrl = match ? match[1] : url;
    const trailing = match ? match[2] : '';
    const safeHref = escapeAttr(cleanUrl);
    return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation();" style="color: #4f46e5; text-decoration: underline; word-break: break-all;">${cleanUrl}</a>${trailing}`;
  });
}

function escapeAttr(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// 앱 시작 시 초기 화면 렌더링
renderView();
