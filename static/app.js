// State management
const state = {
  file: null,
  fileContent: '',
  selectedMode: null,
  selectedModel: null,
  isAnalyzing: false,
  lastOutput: '',
  showingRaw: false,
  editingId: null,
  deletingId: null,
  prompts: [],
  bulkResults: [],
  bulkSummaryModel: null,
  bulkSummaryPrompt: null,
  bulkSummary: null,
  vaults: [],
  selectedVault: null
};

// Initialize on load
document.addEventListener('DOMContentLoaded', () => {
  initializeEventListeners();
  fetchModels();
  fetchPrompts();
  fetchVaults();
  loadBulkSummarySettings();
  restoreLastModel();
  restoreLastUploadPath();
});

// Initialize all event listeners
function initializeEventListeners() {
  // Logo click to reset analyze page
  document.getElementById('logoBtn').addEventListener('click', resetAnalyze);

  // File handling
  const dropZone = document.getElementById('dropZone');
  dropZone.addEventListener('click', () => document.getElementById('fileInput').click());
  dropZone.addEventListener('dragover', handleDragOver);
  dropZone.addEventListener('dragleave', handleDragLeave);
  dropZone.addEventListener('drop', handleDrop);
  document.getElementById('fileInput').addEventListener('change', (e) => {
    if (e.target.files.length > 1) {
      processBulkFiles(e.target.files);
    } else if (e.target.files.length === 1) {
      handleFileInput(e);
    }
  });

  // Navigation
  document.querySelectorAll('.nav-link').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const page = e.target.dataset.page;
      showPage(page, e.target);
    });
  });

  // Run Analysis button
  document.getElementById('runAnalysisBtn').addEventListener('click', runAnalysis);

  // Bulk download and summary
  document.getElementById('bulkDownloadBtn').addEventListener('click', bulkDownloadAll);
  document.getElementById('bulkGenerateSummaryBtn').addEventListener('click', generateBulkSummary);
  document.getElementById('saveBulkSummaryBtn').addEventListener('click', saveBulkSummarySettings);

  // Toolbar buttons
  document.getElementById('toggleRawBtn').addEventListener('click', toggleRaw);
  document.getElementById('copyBtn').addEventListener('click', copyOutput);

  // Save dropdown
  document.addEventListener('click', (e) => {
    if (e.target.closest('.save-dropdown-btn')) {
      const dropdown = e.target.closest('.save-dropdown');
      dropdown.classList.toggle('open');
      e.stopPropagation();
    } else if (!e.target.closest('.save-dropdown-menu')) {
      document.querySelectorAll('.save-dropdown.open').forEach(d => d.classList.remove('open'));
    }
  });

  // Modal buttons
  document.getElementById('newModeBtn').addEventListener('click', openAddModal);
  document.getElementById('editCancel').addEventListener('click', () => closeModal('editModal'));
  document.getElementById('editSave').addEventListener('click', saveEdit);
  document.getElementById('addCancel').addEventListener('click', () => closeModal('addModal'));
  document.getElementById('addSave').addEventListener('click', saveAdd);
  document.getElementById('deleteCancel').addEventListener('click', () => closeModal('deleteModal'));
  document.getElementById('deleteConfirm').addEventListener('click', confirmDelete);

  // Event delegation for toggle status buttons
  document.addEventListener('click', (e) => {
    if (e.target.classList.contains('toggle-status-btn')) {
      toggleModeStatus(e.target.dataset.id);
    }
  });

  // Close modals on overlay click
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        overlay.classList.remove('visible');
      }
    });
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', handleKeyboard);
}

function handleKeyboard(e) {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-overlay.visible').forEach(m => m.classList.remove('visible'));
  }
}

// ===== RESET ANALYZE PAGE =====
function resetAnalyze() {
  // Clear state
  state.file = null;
  state.fileContent = '';
  state.selectedMode = null;
  state.bulkResults = [];
  state.bulkSummary = null;

  // Reset file upload UI
  const dropZone = document.getElementById('dropZone');
  if (dropZone) {
    dropZone.classList.remove('has-file');
    const dropIcon = document.getElementById('dropIcon');
    const dropText = document.getElementById('dropText');
    const fileName = document.getElementById('fileName');
    const fileSize = document.getElementById('fileSize');
    const fileError = document.getElementById('fileError');

    if (dropIcon) dropIcon.textContent = '⊕';
    if (dropText) dropText.classList.remove('hidden');
    if (fileName) fileName.classList.add('hidden');
    if (fileSize) fileSize.classList.add('hidden');
    if (fileError) fileError.style.display = 'none';
  }

  // Reset mode selection
  const modeSelect = document.getElementById('modeSelect');
  if (modeSelect) modeSelect.value = '';

  // Reset context
  const contextInput = document.getElementById('contextInput');
  if (contextInput) contextInput.value = '';

  // Reset result display
  const singleContainer = document.getElementById('singleResultContainer');
  const bulkContainer = document.getElementById('bulkResultsContainer');
  if (singleContainer) singleContainer.style.display = 'block';
  if (bulkContainer) bulkContainer.style.display = 'none';

  const resultBody = document.getElementById('resultBody');
  if (resultBody) {
    resultBody.innerHTML = `
      <div class="placeholder-state">
        <div class="placeholder-icon">◈</div>
        <div class="placeholder-msg">drop a note, pick a model<br>and choose a mode to begin</div>
      </div>
    `;
  }

  const toolbar = document.getElementById('outputToolbar');
  const statusBar = document.getElementById('statusBar');
  if (toolbar) toolbar.classList.add('hidden');
  if (statusBar) statusBar.classList.add('hidden');

  // Go to analyze page
  showPage('analyze', null);
}

// ===== PAGE NAVIGATION =====
function showPage(page, btn) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));

  document.getElementById(`page-${page}`).classList.add('active');
  if (btn) btn.classList.add('active');

  // Update nav link active state when clicking logo
  if (page === 'analyze') {
    const analyzeLink = Array.from(document.querySelectorAll('.nav-link')).find(l => !l.style.display || l.style.display !== 'none');
    // Actually, since we only have the prompts link visible, we don't need to mark it active
  }

  if (page === 'prompts') renderPromptsTable();
}

// ===== FILE HANDLING =====
function handleDragOver(e) {
  e.preventDefault();
  e.stopPropagation();
  document.getElementById('dropZone').classList.add('drag');
}

function handleDragLeave(e) {
  e.preventDefault();
  e.stopPropagation();
  document.getElementById('dropZone').classList.remove('drag');
}

function handleDrop(e) {
  e.preventDefault();
  e.stopPropagation();
  document.getElementById('dropZone').classList.remove('drag');

  if (e.dataTransfer.files.length) {
    processFile(e.dataTransfer.files[0]);
  }
}

function handleFileInput(e) {
  if (e.target.files.length) {
    processFile(e.target.files[0]);
  }
}

function processFile(file) {
  const errorEl = document.getElementById('fileError');
  errorEl.style.display = 'none';

  // Validate file type
  if (!file.name.endsWith('.md')) {
    showFileError('Only .md files are supported');
    return;
  }

  // Validate file size (5MB)
  const maxSize = 5 * 1024 * 1024;
  if (file.size > maxSize) {
    showFileError('File too large — keep it under 5 MB for reliable analysis');
    return;
  }

  state.file = file;
  state.bulkResults = []; // Clear bulk results

  // Hide bulk UI, show single result UI
  document.getElementById('bulkResultsContainer').style.display = 'none';
  document.getElementById('singleResultContainer').style.display = 'block';

  // Update UI
  const dropZone = document.getElementById('dropZone');
  dropZone.classList.remove('drag');
  dropZone.classList.add('has-file');
  document.getElementById('dropIcon').textContent = '✓';
  document.getElementById('dropText').classList.add('hidden');

  const fileName = document.getElementById('fileName');
  fileName.classList.remove('hidden');
  fileName.textContent = file.name;

  const fileSize = document.getElementById('fileSize');
  fileSize.classList.remove('hidden');
  fileSize.textContent = (file.size / 1024).toFixed(1) + ' KB';

  // Save path to localStorage
  localStorage.setItem('memo_last_upload_path', file.name);

  // Read file
  const reader = new FileReader();
  reader.onload = (e) => {
    state.fileContent = e.target.result;
    if (state.selectedMode && state.selectedModel) {
      runAnalysis();
    }
  };
  reader.onerror = () => {
    showFileError('Failed to read file');
  };
  reader.readAsText(file);
}

function showFileError(msg) {
  const errorEl = document.getElementById('fileError');
  errorEl.textContent = '⚠ ' + msg;
  errorEl.style.display = 'block';
}

// ===== MODEL MANAGEMENT =====
async function fetchModels() {
  try {
    const resp = await fetch('/api/models');
    if (!resp.ok) throw new Error('Failed to fetch models');

    const data = await resp.json();
    const models = data.models || [];

    if (models.length === 0) {
      updateModelStatus(false, 'No models found — pull a model with `ollama pull llama3.2`');
      return;
    }

    const select = document.getElementById('modelSelect');
    const bulkSelect = document.getElementById('bulkSummaryModel');
    select.innerHTML = '';
    bulkSelect.innerHTML = '';

    models.forEach(model => {
      const option = document.createElement('option');
      option.value = model;
      option.textContent = model;
      select.appendChild(option);

      const bulkOption = document.createElement('option');
      bulkOption.value = model;
      bulkOption.textContent = model;
      bulkSelect.appendChild(bulkOption);
    });

    // Set initial model and value
    if (models.length > 0) {
      state.selectedModel = models[0];
      select.value = models[0];
      console.log('Initial model set to:', state.selectedModel);
    }

    // Remove old listeners and add new one
    select.onchange = (e) => {
      state.selectedModel = e.target.value;
      console.log('Model changed to:', state.selectedModel);
      localStorage.setItem('memo_last_model', state.selectedModel);
      if (state.file && state.fileContent && state.selectedMode) {
        runAnalysis();
      }
    };

    updateModelStatus(true, `Ollama running · ${models.length} model${models.length === 1 ? '' : 's'}`);
  } catch (error) {
    updateModelStatus(false, "Ollama isn't running — open Terminal and run `ollama serve`");
  }
}

function updateModelStatus(isRunning, text) {
  document.getElementById('statusDot').style.background = isRunning ? 'var(--sage)' : 'var(--red)';
  document.getElementById('modelStatusText').textContent = text;
  if (!isRunning) {
    document.getElementById('modelSelect').disabled = true;
  }
}

function restoreLastModel() {
  const lastModel = localStorage.getItem('memo_last_model');
  if (lastModel) {
    const select = document.getElementById('modelSelect');
    // Restore when options are populated
    setTimeout(() => {
      const option = Array.from(select.options).find(o => o.value === lastModel);
      if (option) {
        select.value = lastModel;
        state.selectedModel = lastModel;
        console.log('Restored last model:', lastModel);
      }
    }, 150);
  }
}

function restoreLastUploadPath() {
  const lastPath = localStorage.getItem('memo_last_upload_path');
  if (lastPath) {
    // This is mainly for the file dialog hint; in a real app you couldn't auto-populate
    // the file input for security reasons
  }
}

// ===== PROMPTS MANAGEMENT =====
async function fetchPrompts() {
  try {
    const resp = await fetch('/api/prompts');
    if (!resp.ok) throw new Error('Failed to fetch prompts');

    state.prompts = await resp.json();
    renderModeButtons();
  } catch (error) {
    console.error('Error fetching prompts:', error);
    state.prompts = [];
  }
}

function renderModeButtons() {
  const select = document.getElementById('modeSelect');
  select.innerHTML = '<option value="">Select a mode…</option>';

  // Only show active modes
  state.prompts.filter(p => p.status === 'active').forEach(prompt => {
    const option = document.createElement('option');
    option.value = prompt.id;
    option.textContent = prompt.name;
    select.appendChild(option);
  });

  // Set up change listener
  select.onchange = (e) => {
    state.selectedMode = e.target.value || null;
    console.log('Mode selected:', state.selectedMode);
  };
}

function getPromptDescription(id) {
  const descriptions = {
    'bullets': 'max 7 key points',
    'paragraph': '140–280 chars',
    'sentiment': 'tone + mood mapping'
  };
  return descriptions[id] || 'custom mode';
}

function selectMode(modeId, btn) {
  document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');

  state.selectedMode = modeId;
  console.log('Mode selected:', modeId);
}

// ===== ANALYSIS =====
async function runAnalysis() {
  console.log('runAnalysis called. State:', {
    isAnalyzing: state.isAnalyzing,
    file: !!state.file,
    fileContent: !!state.fileContent,
    selectedMode: state.selectedMode,
    selectedModel: state.selectedModel
  });

  if (state.isAnalyzing) {
    console.log('Already analyzing');
    return;
  }

  const context = document.getElementById('contextInput').value.trim();
  const hasBulkFiles = state.bulkResults.length > 0;

  if (!state.fileContent && !context && !hasBulkFiles) {
    showFileError('Upload a file or add a context note');
    return;
  }

  // If bulk mode, run bulk analysis instead
  if (hasBulkFiles) {
    analyzeBulkFiles();
    return;
  }

  if (!state.selectedModel) {
    alert('Please select a model');
    return;
  }

  if (!state.selectedMode) {
    alert('Please select an analysis mode');
    return;
  }

  state.isAnalyzing = true;
  state.showingRaw = false;

  const prompt = state.prompts.find(p => p.id === state.selectedMode);
  const modeName = prompt ? prompt.name : state.selectedMode;
  console.log('Starting analysis for mode:', modeName);

  document.getElementById('resultTitle').textContent = modeName;
  document.getElementById('outputToolbar').classList.add('hidden');
  document.getElementById('statusBar').classList.add('hidden');

  // Show loading spinner
  document.getElementById('resultBody').innerHTML = `
    <div class="thinking">
      <div class="dots">
        <div class="dot-anim"></div>
        <div class="dot-anim"></div>
        <div class="dot-anim"></div>
      </div>
      <div class="thinking-label">analyzing with ${escapeHtml(state.selectedModel)}…</div>
    </div>
  `;

  const startTime = Date.now();

  try {
    const context = document.getElementById('contextInput').value.trim();
    let fullContent = state.fileContent || '';

    if (context) {
      fullContent = fullContent
        ? `${context}\n\n---\n\n${fullContent}`
        : context;
    }

    const response = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: fullContent,
        model: state.selectedModel,
        mode_id: state.selectedMode
      })
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }

    // Handle SSE stream
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let output = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split('\n');

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6);
          if (data.startsWith('ERROR:')) {
            throw new Error(data.slice(6));
          }
          // Unescape newlines
          output += data.replace(/\\n/g, '\n');
        }
      }
    }

    state.lastOutput = output;
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

    renderResult(state.selectedMode, elapsed, output);
  } catch (error) {
    document.getElementById('resultBody').innerHTML = `
      <div class="placeholder-state">
        <div class="placeholder-icon">⚠</div>
        <div class="placeholder-msg">Analysis failed — check that Ollama is running and try again</div>
      </div>
    `;
    console.error('Analysis error:', error);
  }

  state.isAnalyzing = false;
}

function renderResult(modeId, elapsed, rawMarkdown) {
  const resultBody = document.getElementById('resultBody');
  let renderedHTML = '';

  if (modeId === 'bullets') {
    const lines = rawMarkdown.split('\n').filter(l => l.trim());
    const items = lines.map(l => l.replace(/^[-*+]\s*/, ''));
    renderedHTML = `
      <div class="result-md rendered-view">
        <ul>${items.map(item => `<li>${parseMarkdownBold(item)}</li>`).join('')}</ul>
      </div>
      <div class="raw-view" id="rawView">${escapeHtml(rawMarkdown)}</div>
    `;
  } else if (modeId === 'paragraph') {
    renderedHTML = `
      <div class="result-md rendered-view">
        <p>${parseMarkdownBold(rawMarkdown)}</p>
      </div>
      <div class="raw-view" id="rawView">${escapeHtml(rawMarkdown)}</div>
    `;
  } else if (modeId === 'sentiment') {
    // Try to parse JSON from output
    let parsed = null;
    try {
      // Try to find JSON in the output
      const jsonMatch = rawMarkdown.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        parsed = JSON.parse(jsonMatch[0]);
      }
    } catch (e) {
      // Fall back to raw display
    }

    if (parsed && parsed.overall_score !== undefined) {
      const score = parseFloat(parsed.overall_score);
      const energy = parseFloat(parsed.energy_level) || 5;
      const scorePercent = (score / 10) * 100;
      const energyPercent = (energy / 10) * 100;

      const themes = Array.isArray(parsed.themes) ? parsed.themes : [];

      renderedHTML = `
        <div class="sentiment-block rendered-view">
          <div>
            <div class="sentiment-label">overall mood score</div>
            <div class="sentiment-score">${score.toFixed(1)} / 10</div>
          </div>
          <div>
            <div class="sentiment-row-label">valence (negative → positive)</div>
            <div class="sentiment-bar-bg">
              <div class="sentiment-bar" style="width:${scorePercent}%;background:var(--amber)"></div>
            </div>
          </div>
          <div>
            <div class="sentiment-row-label">energy level</div>
            <div class="sentiment-bar-bg">
              <div class="sentiment-bar" style="width:${energyPercent}%;background:var(--sage)"></div>
            </div>
          </div>
          <div>
            <div class="sentiment-label" style="margin-bottom:6px">dominant mood</div>
            <div style="font-family:'DM Serif Display',serif;font-size:18px">${escapeHtml(parsed.dominant_mood || 'Neutral')}</div>
          </div>
          <div>
            <div class="sentiment-label" style="margin-bottom:8px">key themes</div>
            <div class="tags">
              ${themes.map(t => `<span class="tag">${escapeHtml(t)}</span>`).join('')}
            </div>
          </div>
          <div>
            <div class="sentiment-label" style="margin-bottom:6px">summary</div>
            <p style="font-size:13px;color:var(--ink-mid);line-height:1.7;font-family:'DM Mono',monospace;font-weight:300">${escapeHtml(parsed.summary || '')}</p>
          </div>
          <div class="raw-view" id="rawView">${escapeHtml(rawMarkdown)}</div>
        </div>
      `;
    } else {
      // Fall back to raw display for sentiment if JSON parsing fails
      renderedHTML = `
        <div class="result-md rendered-view">
          <pre>${escapeHtml(rawMarkdown)}</pre>
        </div>
        <div class="raw-view" id="rawView">${escapeHtml(rawMarkdown)}</div>
      `;
    }
  } else {
    // Default rendering for custom prompts
    renderedHTML = `
      <div class="result-md rendered-view">
        <p>${parseMarkdownBold(rawMarkdown)}</p>
      </div>
      <div class="raw-view" id="rawView">${escapeHtml(rawMarkdown)}</div>
    `;
  }

  resultBody.innerHTML = renderedHTML;
  document.getElementById('outputToolbar').classList.remove('hidden');
  document.getElementById('statusBar').classList.remove('hidden');

  // Update status bar
  document.getElementById('statusFile').textContent = state.file ? state.file.name : 'demo.md';
  document.getElementById('statusModel').textContent = state.selectedModel;
  document.getElementById('statusMode').textContent = state.prompts.find(p => p.id === state.selectedMode)?.name || state.selectedMode;
  document.getElementById('statusTime').textContent = elapsed + 's';

  document.getElementById('toggleRawBtn').textContent = '⌥ raw md';
  state.showingRaw = false;
}

function toggleRaw() {
  const rendered = document.querySelector('.rendered-view');
  const raw = document.getElementById('rawView');
  const btn = document.getElementById('toggleRawBtn');

  if (!rendered || !raw) return;

  state.showingRaw = !state.showingRaw;
  if (state.showingRaw) {
    rendered.classList.add('hidden-view');
    raw.classList.add('visible');
    btn.textContent = '⌥ rendered';
  } else {
    rendered.classList.remove('hidden-view');
    raw.classList.remove('visible');
    btn.textContent = '⌥ raw md';
  }
}

function copyOutput() {
  const btn = document.getElementById('copyBtn');
  try {
    navigator.clipboard.writeText(state.lastOutput);
    btn.textContent = '✓ copied!';
    btn.classList.add('success');
    setTimeout(() => {
      btn.textContent = '⎘ copy';
      btn.classList.remove('success');
    }, 2000);
  } catch (e) {
    console.error('Copy failed:', e);
  }
}

function downloadSingleOutput(method) {
  if (!state.lastOutput) return;

  const timestamp = new Date().toLocaleDateString('en-GB');
  const modeName = state.prompts.find(p => p.id === state.selectedMode)?.name || state.selectedMode;
  const filename = (state.file ? state.file.name.replace('.md', '') : 'note') + '-' + state.selectedMode + '.md';

  const header = `> generated by memo · ${timestamp}\n> mode: ${modeName}\n\n`;
  const content = header + state.lastOutput;
  const blob = new Blob([content], { type: 'text/markdown' });

  if (method === 'auto') {
    // Auto-save to downloads
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  } else if (method === 'ask') {
    // Show file picker
    saveFileWithPicker(blob, filename);
  }

  closeSaveDropdown('singleSaveDropdown');
}

async function saveFileWithPicker(blob, defaultName) {
  // Check for File System Access API support
  const hasFileSystemAPI = typeof window.showSaveFilePicker !== 'undefined';

  if (!hasFileSystemAPI) {
    alert(
      'Your browser does not support selecting save locations.\n\n' +
      'Please use:\n' +
      '• Google Chrome\n' +
      '• Microsoft Edge\n' +
      '• Opera\n\n' +
      'Or use "save to downloads" option.\n\n' +
      'File will be saved to Downloads with the default name.'
    );
    // Still download with default name
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = defaultName;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }

  try {
    const handle = await window.showSaveFilePicker({
      suggestedName: defaultName,
      types: [{ description: 'Markdown Files', accept: { 'text/markdown': ['.md'] } }]
    });
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    console.log('File saved successfully');
  } catch (err) {
    if (err.name === 'AbortError') {
      console.log('User cancelled save dialog');
      return;
    }
    console.error('File save error:', err);
    // Fallback to download
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = defaultName;
    a.click();
    URL.revokeObjectURL(url);
  }
}

// ===== PROMPTS CRUD =====
function renderPromptsTable() {
  loadBulkSummarySettings();
  const tbody = document.getElementById('promptsBody');
  tbody.innerHTML = state.prompts.map(prompt => `
    <tr>
      <td style="font-weight:500">${escapeHtml(prompt.name)}</td>
      <td style="color:var(--ink-light);max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(prompt.prompt.substring(0, 55))}…</td>
      <td><span class="badge" style="background: ${prompt.status === 'active' ? 'var(--amber-light)' : 'var(--sand)'}; color: ${prompt.status === 'active' ? 'var(--amber)' : 'var(--ink-light)'};">${escapeHtml(prompt.status)}</span></td>
      <td style="white-space:nowrap">
        <button class="action-btn toggle-status-btn" data-id="${prompt.id}" style="background: ${prompt.status === 'active' ? 'white; border: 1px solid #E8C0BE; color: var(--red);' : 'var(--sand); border: 1px solid var(--warm); color: var(--ink);'};">${prompt.status === 'active' ? 'deactivate' : 'activate'}</button>
        <button class="action-btn edit" data-id="${prompt.id}" onclick="openEditModal('${prompt.id}')">edit</button>
        <button class="action-btn delete" data-id="${prompt.id}" onclick="openDeleteModal('${prompt.id}')">delete</button>
      </td>
    </tr>
  `).join('');
}

function openEditModal(promptId) {
  const prompt = state.prompts.find(p => p.id === promptId);
  if (!prompt) return;

  state.editingId = promptId;
  document.getElementById('editName').value = prompt.name;
  document.getElementById('editPrompt').value = prompt.prompt;
  document.getElementById('editModalSub').textContent = 'editing · ' + prompt.name;

  openModal('editModal');
  setTimeout(() => document.getElementById('editName').focus(), 50);
}

async function saveEdit() {
  const name = document.getElementById('editName').value.trim();
  const prompt = document.getElementById('editPrompt').value.trim();

  if (!name || !prompt) return;

  try {
    const resp = await fetch(`/api/prompts/${state.editingId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, prompt })
    });

    if (!resp.ok) throw new Error('Failed to update');

    closeModal('editModal');
    await fetchPrompts();
  } catch (error) {
    console.error('Edit error:', error);
  }
}

function openAddModal() {
  document.getElementById('addName').value = '';
  document.getElementById('addPrompt').value = '';
  openModal('addModal');
  setTimeout(() => document.getElementById('addName').focus(), 50);
}

async function saveAdd() {
  const name = document.getElementById('addName').value.trim();
  const prompt = document.getElementById('addPrompt').value.trim();

  if (!name || !prompt) return;

  try {
    const resp = await fetch('/api/prompts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, prompt })
    });

    if (!resp.ok) throw new Error('Failed to create');

    closeModal('addModal');
    await fetchPrompts();
  } catch (error) {
    console.error('Add error:', error);
  }
}

function openDeleteModal(promptId) {
  const prompt = state.prompts.find(p => p.id === promptId);
  if (!prompt) return;

  state.deletingId = promptId;
  document.getElementById('deleteModeName').textContent = `"${prompt.name}"`;
  openModal('deleteModal');
}

async function confirmDelete() {
  try {
    const resp = await fetch(`/api/prompts/${state.deletingId}`, {
      method: 'DELETE'
    });

    if (!resp.ok) throw new Error('Failed to delete');

    closeModal('deleteModal');
    await fetchPrompts();
  } catch (error) {
    console.error('Delete error:', error);
  }
}

async function toggleModeStatus(promptId) {
  console.log('toggleModeStatus called with:', promptId);
  const prompt = state.prompts.find(p => p.id === promptId);
  if (!prompt) {
    console.error('Prompt not found:', promptId);
    return;
  }

  // Find and disable the button
  const btn = document.querySelector(`[data-id="${promptId}"].toggle-status-btn`);
  if (!btn) return;

  const originalText = btn.textContent;
  btn.disabled = true;

  const newStatus = prompt.status === 'active' ? 'inactive' : 'active';
  const actionText = newStatus === 'active' ? 'activating...' : 'deactivating...';
  btn.textContent = actionText;
  btn.style.cursor = 'wait';

  console.log('Toggling', promptId, 'from', prompt.status, 'to', newStatus);

  try {
    const resp = await fetch(`/api/prompts/${promptId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus })
    });

    console.log('Response:', resp.status);
    if (!resp.ok) throw new Error('Failed to update');

    await fetchPrompts();
  } catch (error) {
    console.error('Toggle status error:', error);
    alert('Failed to update status');
    btn.disabled = false;
    btn.textContent = originalText;
    btn.style.cursor = 'pointer';
  }
}

// ===== MODAL UTILS =====
function openModal(id) {
  document.getElementById(id).classList.add('visible');
}

function closeModal(id) {
  document.getElementById(id).classList.remove('visible');
}

// ===== BULK ANALYSIS =====
function handleBulkDrop(e) {
  e.preventDefault();
  e.stopPropagation();
  document.getElementById('bulkDropZone').classList.remove('drag');
  if (e.dataTransfer.files.length) {
    processBulkFiles(e.dataTransfer.files);
  }
}

function handleBulkFileInput(e) {
  if (e.target.files.length) {
    processBulkFiles(e.target.files);
  }
}

async function processBulkFiles(files) {
  const errorEl = document.getElementById('fileError');
  errorEl.style.display = 'none';

  state.file = null;
  state.fileContent = '';
  state.bulkResults = [];
  const validFiles = [];

  // Validate files
  for (let file of files) {
    if (!file.name.endsWith('.md')) {
      errorEl.textContent = '⚠ Only .md files are supported';
      errorEl.style.display = 'block';
      continue;
    }
    if (file.size > 5 * 1024 * 1024) {
      errorEl.textContent = '⚠ File too large — keep it under 5 MB for reliable analysis';
      errorEl.style.display = 'block';
      continue;
    }
    validFiles.push(file);
  }

  if (validFiles.length === 0) return;

  // Hide single result UI, show bulk UI
  document.getElementById('singleResultContainer').style.display = 'none';
  document.getElementById('bulkResultsContainer').style.display = 'block';

  // Update drop zone UI
  const dropZone = document.getElementById('dropZone');
  dropZone.classList.remove('drag');
  dropZone.classList.add('has-file');
  document.getElementById('dropIcon').textContent = '✓';
  document.getElementById('dropText').classList.add('hidden');

  const fileName = document.getElementById('fileName');
  fileName.classList.remove('hidden');
  fileName.textContent = validFiles.length + ' file(s) selected';

  document.getElementById('fileSize').classList.add('hidden');

  // Read all files
  for (let file of validFiles) {
    const content = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = () => reject();
      reader.readAsText(file);
    });

    state.bulkResults.push({
      fileName: file.name,
      fileContent: content,
      output: null,
      isAnalyzing: true
    });
  }

  renderBulkCards();
  await analyzeBulkFiles();
}

async function analyzeBulkFiles() {
  if (!state.selectedModel || !state.selectedMode) {
    alert('Please select a model and mode before analyzing');
    return;
  }

  const context = document.getElementById('contextInput')?.value.trim() || '';

  for (let i = 0; i < state.bulkResults.length; i++) {
    const result = state.bulkResults[i];
    if (!result.isAnalyzing) continue;

    let fullContent = result.fileContent;
    if (context) {
      fullContent = `${context}\n\n---\n\n${fullContent}`;
    }

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: fullContent,
          model: state.selectedModel,
          mode_id: state.selectedMode
        })
      });

      if (!response.ok) throw new Error('Analysis failed');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let output = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n');
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (!data.startsWith('ERROR:')) {
              output += data.replace(/\\n/g, '\n');
            }
          }
        }
      }

      result.output = output;
      result.isAnalyzing = false;
    } catch (error) {
      result.output = 'Analysis failed';
      result.isAnalyzing = false;
    }

    renderBulkCards();
  }

  document.getElementById('bulkDownloadBtn').style.display = 'block';
}

function renderBulkCards() {
  const grid = document.getElementById('bulkResultsGrid');
  const countEl = document.getElementById('bulkResultsCount');

  if (state.bulkResults.length === 0) {
    grid.innerHTML = '<div style="text-align: center; grid-column: 1/-1; padding: 2rem; color: var(--ink-light);"><div style="font-size: 32px; opacity: 0.4; margin-bottom: 1rem;">◈</div><div>Uploading files…</div></div>';
    countEl.textContent = '';
    return;
  }

  const doneCount = state.bulkResults.filter(r => !r.isAnalyzing).length;
  countEl.textContent = `${doneCount} / ${state.bulkResults.length} analyzed`;

  // Show generate summary button when all are done
  const generateBtn = document.getElementById('bulkGenerateSummaryBtn');
  if (doneCount === state.bulkResults.length && state.bulkResults.length > 0) {
    generateBtn.style.display = 'block';
  } else {
    generateBtn.style.display = 'none';
  }

  grid.innerHTML = state.bulkResults.map((result, idx) => `
    <div class="bulk-card">
      <div class="bulk-card-header">
        <div class="bulk-card-title">${escapeHtml(result.fileName)}</div>
        <div class="bulk-card-toolbar">
          <button class="toolbar-btn bulk-raw-btn" data-idx="${idx}" id="bulkRawBtn${idx}">⌥ raw</button>
          <div class="toolbar-divider"></div>
          <button class="toolbar-btn primary bulk-copy-btn" data-idx="${idx}">⎘ copy</button>
          <div class="save-dropdown" id="bulkSaveDropdown${idx}">
            <button class="toolbar-btn save-dropdown-btn">↓ save to vault</button>
            <div class="save-dropdown-menu bulkVaultMenu" data-idx="${idx}"></div>
          </div>
        </div>
      </div>
      <div class="bulk-card-body">
        ${result.isAnalyzing
          ? '<div style="display: flex; align-items: center; justify-content: center; height: 100%; color: var(--ink-light);"><div>⏳ analyzing…</div></div>'
          : '<div class="rendered-view" id="bulkRendered${idx}">' + renderBulkOutput(result.output) + '</div><div class="raw-view" id="bulkRaw${idx}" style="display: none; font-family: DM Mono, monospace; white-space: pre-wrap;">' + escapeHtml(result.output) + '</div>'
        }
      </div>
    </div>
  `).join('');

  // Attach event listeners
  document.querySelectorAll('.bulk-raw-btn').forEach(btn => {
    btn.addEventListener('click', () => toggleBulkRaw(parseInt(btn.dataset.idx)));
  });
  document.querySelectorAll('.bulk-copy-btn').forEach(btn => {
    btn.addEventListener('click', () => copyBulkOutput(parseInt(btn.dataset.idx)));
  });

  // Populate bulk vault menus
  document.querySelectorAll('.bulkVaultMenu').forEach(menu => {
    const idx = menu.dataset.idx;
    menu.innerHTML = state.vaults.map(vault =>
      `<button onclick="showBulkVaultFolders(${idx}, '${vault.path}')">${escapeHtml(vault.name)}</button>`
    ).join('');
  });
}

function renderBulkOutput(output) {
  if (!output) return '<p style="color: var(--ink-light);">No output</p>';

  // Try to parse as JSON (sentiment analysis)
  let parsed = null;
  try {
    const jsonMatch = output.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      parsed = JSON.parse(jsonMatch[0]);
    }
  } catch (e) {
    // Not JSON, continue
  }

  if (parsed && parsed.overall_score !== undefined) {
    const score = parseFloat(parsed.overall_score);
    const energy = parseFloat(parsed.energy_level) || 5;
    const scorePercent = (score / 10) * 100;
    const energyPercent = (energy / 10) * 100;
    const themes = Array.isArray(parsed.themes) ? parsed.themes : [];

    return `
      <div style="display: flex; flex-direction: column; gap: 1rem;">
        <div>
          <div style="font-size: 10px; letter-spacing: 0.06em; color: var(--ink-light); text-transform: uppercase;">overall mood score</div>
          <div style="font-family: 'DM Serif Display', serif; font-size: 28px; color: var(--amber); line-height: 1;">${score.toFixed(1)} / 10</div>
        </div>
        <div>
          <div style="font-size: 11px; color: var(--ink-mid);">valence (negative → positive)</div>
          <div style="background: var(--warm); border-radius: 3px; height: 6px; margin: 4px 0 12px; overflow: hidden;">
            <div style="height: 100%; border-radius: 3px; width: ${scorePercent}%; background: var(--amber);"></div>
          </div>
        </div>
        <div>
          <div style="font-size: 11px; color: var(--ink-mid);">energy level</div>
          <div style="background: var(--warm); border-radius: 3px; height: 6px; margin: 4px 0 12px; overflow: hidden;">
            <div style="height: 100%; border-radius: 3px; width: ${energyPercent}%; background: var(--sage);"></div>
          </div>
        </div>
        <div>
          <div style="font-size: 10px; letter-spacing: 0.06em; color: var(--ink-light); text-transform: uppercase; margin-bottom: 6px;">dominant mood</div>
          <div style="font-family: 'DM Serif Display', serif; font-size: 16px;">${escapeHtml(parsed.dominant_mood || 'Neutral')}</div>
        </div>
        <div>
          <div style="font-size: 10px; letter-spacing: 0.06em; color: var(--ink-light); text-transform: uppercase; margin-bottom: 8px;">key themes</div>
          <div style="display: flex; flex-wrap: wrap; gap: 6px;">
            ${themes.map(t => `<span style="font-size: 11px; padding: 3px 10px; border-radius: 12px; background: var(--sand); color: var(--ink-mid); border: 1px solid var(--warm);">${escapeHtml(t)}</span>`).join('')}
          </div>
        </div>
        <div>
          <div style="font-size: 10px; letter-spacing: 0.06em; color: var(--ink-light); text-transform: uppercase; margin-bottom: 6px;">summary</div>
          <p style="font-size: 12px; color: var(--ink-mid); line-height: 1.6; font-family: 'DM Mono', monospace; font-weight: 300; margin: 0;">${escapeHtml(parsed.summary || '')}</p>
        </div>
      </div>
    `;
  }

  // Check if it looks like bullets
  if (output.includes('\n- ') || output.includes('\n* ') || output.includes('\n+ ')) {
    const lines = output.split('\n').filter(l => l.trim());
    const items = lines.map(l => l.replace(/^[-*+]\s*/, ''));
    return '<ul style="padding-left: 1.25rem;">' + items.map(item => `<li>${parseMarkdownBold(item)}</li>`).join('') + '</ul>';
  }

  return '<p>' + parseMarkdownBold(output) + '</p>';
}

function toggleBulkRaw(idx) {
  const rendered = document.getElementById(`bulkRendered${idx}`);
  const raw = document.getElementById(`bulkRaw${idx}`);
  const btn = document.getElementById(`bulkRawBtn${idx}`);

  if (!rendered || !raw) return;

  const isShowingRaw = raw.style.display !== 'none';
  if (isShowingRaw) {
    rendered.style.display = 'block';
    raw.style.display = 'none';
    btn.textContent = '⌥ raw';
  } else {
    rendered.style.display = 'none';
    raw.style.display = 'block';
    btn.textContent = '⌥ rendered';
  }
}

function copyBulkOutput(idx) {
  const result = state.bulkResults[idx];
  navigator.clipboard.writeText(result.output);
  const btn = event.target;
  btn.textContent = '✓ copied!';
  btn.classList.add('success');
  setTimeout(() => {
    btn.textContent = '⎘ copy';
    btn.classList.remove('success');
  }, 2000);
}

async function showBulkVaultFolders(idx, vaultPath) {
  try {
    const resp = await fetch(`/api/vaults/folders?vault_path=${encodeURIComponent(vaultPath)}`);
    if (!resp.ok) throw new Error('Failed to fetch folders');
    const data = await resp.json();
    const folders = data.folders || [];

    // Update the menu with folder options
    const menu = document.querySelector(`.bulkVaultMenu[data-idx="${idx}"]`);
    if (menu) {
      menu.innerHTML = folders.map(folder =>
        `<button onclick="saveBulkToVault(${idx}, '${vaultPath}', '${folder.path}')">${escapeHtml(folder.name)}</button>`
      ).join('');
    }
  } catch (error) {
    console.error('Error fetching folders:', error);
    alert('Failed to load vault folders');
  }
}

async function saveBulkToVault(idx, vaultPath, folderPath) {
  const result = state.bulkResults[idx];
  const timestamp = new Date().toLocaleDateString('en-GB');
  const modeName = state.prompts.find(p => p.id === state.selectedMode)?.name || state.selectedMode;
  const filename = result.fileName.replace('.md', '') + '-' + state.selectedMode + '.md';

  const header = `> generated by memo · ${timestamp}\n> mode: ${modeName}\n\n`;
  const content = header + result.output;

  try {
    const resp = await fetch('/api/save-to-vault', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: content,
        vault_path: vaultPath,
        folder_path: folderPath,
        filename: filename
      })
    });

    if (!resp.ok) throw new Error('Failed to save');

    closeSaveDropdown(`bulkSaveDropdown${idx}`);
    alert(`Saved: ${filename}`);
  } catch (error) {
    console.error('Save error:', error);
    alert('Failed to save to vault');
  }
}

function bulkDownloadAll() {
  state.bulkResults.forEach((result, idx) => {
    setTimeout(() => {
      downloadBulkOutput(idx);
    }, idx * 200);
  });
}

// ===== OBSIDIAN VAULTS =====
async function fetchVaults() {
  try {
    const resp = await fetch('/api/vaults');
    if (!resp.ok) throw new Error('Failed to fetch vaults');
    const data = await resp.json();
    state.vaults = data.vaults || [];
    populateVaultMenus();
  } catch (error) {
    console.error('Error fetching vaults:', error);
    state.vaults = [];
  }
}

function populateVaultMenus() {
  if (state.vaults.length === 0) {
    console.log('No Obsidian vaults found');
    return;
  }

  // Populate single result vault menu
  const singleMenu = document.getElementById('singleVaultMenu');
  if (singleMenu) {
    singleMenu.innerHTML = state.vaults.map(vault =>
      `<button data-vault-path="${vault.path}" class="vault-selector" onclick="showVaultFolders('${vault.path}', 'single')">${escapeHtml(vault.name)}</button>`
    ).join('');
  }

  // Populate summary vault menu
  const summaryMenu = document.getElementById('summaryVaultMenu');
  if (summaryMenu) {
    summaryMenu.innerHTML = state.vaults.map(vault =>
      `<button data-vault-path="${vault.path}" class="vault-selector" onclick="showVaultFolders('${vault.path}', 'summary')">${escapeHtml(vault.name)}</button>`
    ).join('');
  }
}

async function showVaultFolders(vaultPath, type) {
  try {
    const resp = await fetch(`/api/vaults/folders?vault_path=${encodeURIComponent(vaultPath)}`);
    if (!resp.ok) throw new Error('Failed to fetch folders');
    const data = await resp.json();
    const folders = data.folders || [];

    // Update the menu with folder options
    let menuId;
    if (type === 'single') {
      menuId = 'singleVaultMenu';
    } else if (type === 'summary') {
      menuId = 'summaryVaultMenu';
    } else {
      return;
    }

    const menu = document.getElementById(menuId);
    if (menu) {
      menu.innerHTML = folders.map(folder =>
        `<button onclick="saveToVault('${vaultPath}', '${folder.path}', '${type}')">${escapeHtml(folder.name)}</button>`
      ).join('');
    }
  } catch (error) {
    console.error('Error fetching folders:', error);
    alert('Failed to load vault folders');
  }
}

async function saveToVault(vaultPath, folderPath, type) {
  let content = '';
  let filename = '';
  const timestamp = new Date().toLocaleDateString('en-GB');

  if (type === 'single') {
    if (!state.lastOutput) return;
    const modeName = state.prompts.find(p => p.id === state.selectedMode)?.name || state.selectedMode;
    filename = (state.file ? state.file.name.replace('.md', '') : 'note') + '-' + state.selectedMode + '.md';
    const header = `> generated by memo · ${timestamp}\n> mode: ${modeName}\n\n`;
    content = header + state.lastOutput;
  } else if (type === 'summary') {
    if (!state.bulkSummary) return;
    filename = 'bulk-summary-' + state.selectedMode + '.md';
    const header = `> generated by memo · ${timestamp}\n> mode: bulk summary\n\n`;
    content = header + state.bulkSummary;
  } else if (type === 'bulk') {
    // For bulk, handled separately
    return;
  }

  try {
    const resp = await fetch('/api/save-to-vault', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: content,
        vault_path: vaultPath,
        folder_path: folderPath,
        filename: filename
      })
    });

    if (!resp.ok) throw new Error('Failed to save');

    closeSaveDropdown(type === 'single' ? 'singleSaveDropdown' : 'summarySaveDropdown');
    alert(`Saved to vault: ${filename}`);
  } catch (error) {
    console.error('Save error:', error);
    alert('Failed to save to vault');
  }
}

// ===== BULK SUMMARY =====
function loadBulkSummarySettings() {
  const saved = localStorage.getItem('memo_bulk_summary_settings');
  if (saved) {
    const settings = JSON.parse(saved);
    state.bulkSummaryModel = settings.model;
    state.bulkSummaryPrompt = settings.prompt;

    const modelSelect = document.getElementById('bulkSummaryModel');
    const promptInput = document.getElementById('bulkSummaryPrompt');

    if (modelSelect && state.bulkSummaryModel) {
      modelSelect.value = state.bulkSummaryModel;
    }
    if (promptInput && state.bulkSummaryPrompt) {
      promptInput.value = state.bulkSummaryPrompt;
    }
  }
}

function saveBulkSummarySettings() {
  const model = document.getElementById('bulkSummaryModel').value;
  const prompt = document.getElementById('bulkSummaryPrompt').value.trim();

  if (!model || !prompt) {
    alert('Please select a model and enter a prompt');
    return;
  }

  state.bulkSummaryModel = model;
  state.bulkSummaryPrompt = prompt;

  localStorage.setItem('memo_bulk_summary_settings', JSON.stringify({
    model,
    prompt
  }));

  alert('Bulk summary settings saved!');
}

async function generateBulkSummary() {
  if (!state.bulkSummaryModel || !state.bulkSummaryPrompt) {
    alert('Please configure bulk summary settings first');
    return;
  }

  document.getElementById('bulkSummarySection').style.display = 'block';
  document.getElementById('bulkGenerateSummaryBtn').style.display = 'none';

  const bulkContent = state.bulkResults
    .map(r => `## ${r.fileName}\n\n${r.output}`)
    .join('\n\n---\n\n');

  try {
    const response = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: bulkContent,
        model: state.bulkSummaryModel,
        system_prompt: state.bulkSummaryPrompt
      })
    });

    if (!response.ok) throw new Error('Summary generation failed');

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let output = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      const lines = chunk.split('\n');
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6);
          if (!data.startsWith('ERROR:')) {
            output += data.replace(/\\n/g, '\n');
          }
        }
      }
    }

    state.bulkSummary = output;
    const summaryBody = document.getElementById('bulkSummaryBody');
    summaryBody.innerHTML = '<div class="result-md rendered-view"><p>' + parseMarkdownBold(output) + '</p></div>';
  } catch (error) {
    document.getElementById('bulkSummaryBody').innerHTML = '<div style="color: var(--red);">Failed to generate summary</div>';
  }
}

// ===== SAVE UTILITIES =====
function closeSaveDropdown(id) {
  const dropdown = document.getElementById(id);
  if (dropdown) dropdown.classList.remove('open');
}

function downloadBulkSummary(method) {
  if (!state.bulkSummary) return;

  const timestamp = new Date().toLocaleDateString('en-GB');
  const filename = 'bulk-summary-' + state.selectedMode + '.md';

  const header = `> generated by memo · ${timestamp}\n> mode: bulk summary\n\n`;
  const content = header + state.bulkSummary;
  const blob = new Blob([content], { type: 'text/markdown' });

  if (method === 'auto') {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  } else if (method === 'ask') {
    saveFileWithPicker(blob, filename);
  }

  closeSaveDropdown('summarySaveDropdown');
}

// ===== UTILITIES =====
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function parseMarkdownBold(text) {
  // Convert **text** to <strong>text</strong>
  return escapeHtml(text).replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
}
