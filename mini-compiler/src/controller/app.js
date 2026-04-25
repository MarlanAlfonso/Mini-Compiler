// src/controller/app.js
import { lexicalAnalyze } from '../model/lexical.js';
import { syntaxAnalyze } from '../model/syntax.js';
import { semanticAnalyze } from '../model/semantic.js';

// ===== STATE MANAGEMENT =====
const state = {
  currentStage: 'initial',
  fileName: '',
  fileContent: '',
  fileSize: 0,
  currentTheme: 'light',
  lexicalResult: null,
  syntaxResult: null,
  semanticResult: null
};

// ===== DOM ELEMENTS =====
const elements = {
  themeBtn: document.getElementById('themeBtn'),
  body: document.body,
  openFileBtn: document.getElementById('openFileBtn'),
  lexicalBtn: document.getElementById('lexicalBtn'),
  syntaxBtn: document.getElementById('syntaxBtn'),
  semanticBtn: document.getElementById('semanticBtn'),
  clearBtn: document.getElementById('clearBtn'),
  fileInput: document.getElementById('fileInput'),
  header: document.querySelector('.header'),
  sidebar: document.getElementById('sidebar'),
  contentArea: document.getElementById('contentArea'),
  filePanel: document.getElementById('filePanel'),
  lexicalPanel: document.getElementById('lexicalPanel'),
  syntaxPanel: document.getElementById('syntaxPanel'),
  semanticPanel: document.getElementById('semanticPanel'),
  fileInfo: document.getElementById('fileInfo'),
  fileContent: document.getElementById('fileContent'),
  lexicalResult: document.getElementById('lexicalResult'),
  syntaxResult: document.getElementById('syntaxResult'),
  semanticResult: document.getElementById('semanticResult'),
  loadingOverlay: document.getElementById('loadingOverlay'),
  loadingText: document.getElementById('loadingText')
};

// ===== INITIALIZATION =====
function init() {
  setupEventListeners();
  setupInitialLayout();
  loadThemePreference();
  setupResizeHandlers();
}

function setupEventListeners() {
  elements.themeBtn.addEventListener('click', toggleTheme);
  elements.openFileBtn.addEventListener('click', handleOpenFile);
  elements.lexicalBtn.addEventListener('click', handleLexicalAnalysis);
  elements.syntaxBtn.addEventListener('click', handleSyntaxAnalysis);
  elements.semanticBtn.addEventListener('click', handleSemanticAnalysis);
  elements.clearBtn.addEventListener('click', handleClear);
  elements.fileInput.addEventListener('change', handleFileSelected);
  
  document.querySelectorAll('.view-control-btn').forEach(btn => {
    btn.addEventListener('click', handleLayoutChange);
  });
}

function setupInitialLayout() {
  elements.header.classList.add('centered');
  elements.sidebar.classList.add('centered');
  elements.contentArea.style.display = 'none';
}

// ===== THEME MANAGEMENT =====
function toggleTheme() {
  state.currentTheme = state.currentTheme === 'light' ? 'dark' : 'light';
  elements.body.className = state.currentTheme + '-mode';
  localStorage.setItem('theme', state.currentTheme);
}

function loadThemePreference() {
  const savedTheme = localStorage.getItem('theme') || 'light';
  state.currentTheme = savedTheme;
  elements.body.className = savedTheme + '-mode';
}

// ===== FILE HANDLING =====
function handleOpenFile() {
  elements.fileInput.click();
}

function handleFileSelected(event) {
  const file = event.target.files[0];
  if (!file) return;

  state.fileName = file.name;
  state.fileSize = file.size;

  const reader = new FileReader();
  reader.onload = (e) => {
    state.fileContent = e.target.result;
    transitionToFileLoaded();
  };
  reader.readAsText(file);
}

function transitionToFileLoaded() {
  state.currentStage = 'file-loaded';
  
  elements.header.classList.remove('centered');
  elements.sidebar.classList.remove('centered');
  elements.sidebar.classList.add('visible');
  elements.contentArea.style.display = 'grid';
  elements.contentArea.classList.add('layout-left');
  
  setTimeout(() => {
    elements.contentArea.classList.add('visible');
  }, 100);
  
  displayFileInfo();
  
  updateButtonStates({
    openFile: false,
    lexical: true,
    syntax: false,
    semantic: false,
    clear: true
  });
}

function displayFileInfo() {
  elements.fileInfo.innerHTML = `
    <p class="file-name" title="${state.fileName}">${state.fileName}</p>
    <p class="file-meta">Size: ${formatFileSize(state.fileSize)}</p>
  `;
  elements.fileContent.textContent = state.fileContent || 'File is empty';
}

function formatFileSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

// ===== ANALYSIS HANDLERS =====
async function handleLexicalAnalysis() {
  showLoading('Performing Lexical Analysis...');
  
  await delay(800);
  
  try {
    const result = lexicalAnalyze(state.fileContent);
    state.lexicalResult = result;
    
    if (result.success) {
      displayResult(
        elements.lexicalResult, 
        'success', 
        'PASSED',
        null  // No additional details
      );
      
      updateButtonStates({
        openFile: false,
        lexical: false,
        syntax: true,
        semantic: false,
        clear: true
      });
      state.currentStage = 'lexical';
    } else {
      const errorDetails = result.errors.join('\n');
      displayResult(
        elements.lexicalResult, 
        'error', 
        'FAILED',
        errorDetails
      );
      
      updateButtonStates({
        openFile: false,
        lexical: false,
        syntax: false,
        semantic: false,
        clear: true
      });
    }
  } catch (error) {
    displayResult(
      elements.lexicalResult, 
      'error', 
      'ERROR',
      error.message
    );
  }
  
  hideLoading();
}

async function handleSyntaxAnalysis() {
  showLoading('Performing Syntax Analysis...');
  
  await delay(800);
  
  try {
    const result = syntaxAnalyze(state.fileContent);
    state.syntaxResult = result;
    
    if (result.success) {
      displayResult(
        elements.syntaxResult, 
        'success', 
        'PASSED',
        null  // No additional details
      );
      
      updateButtonStates({
        openFile: false,
        lexical: false,
        syntax: false,
        semantic: true,
        clear: true
      });
      state.currentStage = 'syntax';
    } else {
      const errorDetails = result.errors.join('\n');
      displayResult(
        elements.syntaxResult, 
        'error', 
        'FAILED',
        errorDetails
      );
      
      updateButtonStates({
        openFile: false,
        lexical: false,
        syntax: false,
        semantic: false,
        clear: true
      });
    }
  } catch (error) {
    displayResult(
      elements.syntaxResult, 
      'error', 
      'ERROR',
      error.message
    );
  }
  
  hideLoading();
}

async function handleSemanticAnalysis() {
  showLoading('Performing Semantic Analysis...');
  
  await delay(800);
  
  try {
    if (!state.syntaxResult || !state.syntaxResult.ast) {
      displayResult(
        elements.semanticResult, 
        'error', 
        'ERROR',
        'No valid AST available. Please run syntax analysis first.'
      );
      hideLoading();
      return;
    }
    
    const result = semanticAnalyze(state.syntaxResult.ast);
    state.semanticResult = result;
    
    if (result.success) {
      displayResult(
        elements.semanticResult, 
        'success', 
        'PASSED',
        null  // No additional details
      );
      
      updateButtonStates({
        openFile: false,
        lexical: false,
        syntax: false,
        semantic: false,
        clear: true
      });
      state.currentStage = 'semantic';
    } else {
      let errorOutput = '';
      if (result.info && result.info.messages) {
        const errors = result.info.messages.filter(m => m.kind === 'error');
        errorOutput = errors.map(e => e.text).join('\n');
      } else if (result.error) {
        errorOutput = result.error;
      }
      
      displayResult(
        elements.semanticResult, 
        'error', 
        'FAILED',
        errorOutput
      );
      
      updateButtonStates({
        openFile: false,
        lexical: false,
        syntax: false,
        semantic: false,
        clear: true
      });
    }
  } catch (error) {
    displayResult(
      elements.semanticResult, 
      'error', 
      'ERROR',
      error.message
    );
  }
  
  hideLoading();
}

// ===== DISPLAY FUNCTIONS =====
function displayResult(element, type, message, details) {
  const statusClass = type === 'success' ? 'status-success' : 'status-error';
  element.innerHTML = `
    <div class="status-message ${statusClass}">
      ${message}
    </div>
    ${details ? `<div class="error-details">${details}</div>` : ''}
  `;
}

function updateButtonStates(states) {
  elements.openFileBtn.disabled = !states.openFile;
  elements.lexicalBtn.disabled = !states.lexical;
  elements.syntaxBtn.disabled = !states.syntax;
  elements.semanticBtn.disabled = !states.semantic;
  elements.clearBtn.disabled = !states.clear;
}

// ===== LOADING OVERLAY =====
function showLoading(text) {
  elements.loadingText.textContent = text;
  elements.loadingOverlay.classList.add('active');
}

function hideLoading() {
  elements.loadingOverlay.classList.remove('active');
}

// ===== CLEAR FUNCTION =====
function handleClear() {
  // step 1: Reset application state
  state.currentStage = 'initial';
  state.fileName = '';
  state.fileContent = '';
  state.fileSize = 0;
  state.lexicalResult = null;
  state.syntaxResult = null;
  state.semanticResult = null;
  
  // Step 2: Reset file input
  elements.fileInput.value = '';

  // Step 3: Clear all result panels
  elements.fileInfo.innerHTML = '<p class="placeholder">No file selected</p>';
  elements.fileContent.textContent = '';
  elements.lexicalResult.innerHTML = '<p class="placeholder">Awaiting analysis...</p>';
  elements.syntaxResult.innerHTML = '<p class="placeholder">Awaiting analysis...</p>';
  elements.semanticResult.innerHTML = '<p class="placeholder">Awaiting analysis...</p>';
  
  // Step 4: Reset layout classes
  elements.contentArea.classList.remove('layout-left', 'layout-top', 'layout-right');
  
  // Step 5: Reset view control buttons
  document.querySelectorAll('.view-control-btn').forEach(btn => {
    btn.classList.remove('active');
    if (btn.dataset.layout === 'left') {
      btn.classList.add('active');
    }
  });
  
  // Step 6: Animate back to initial state
  elements.contentArea.classList.remove('visible');
  setTimeout(() => {
    // Hide panels
    elements.contentArea.style.display = 'none';

    // Recenter UI
    elements.sidebar.classList.remove('visible');
    elements.sidebar.classList.add('centered');
    elements.header.classList.add('centered');
    
    // Reset button states
    updateButtonStates({
      openFile: true,
      lexical: false,
      syntax: false,
      semantic: false,
      clear: false
    });
  }, 300);
}

// ===== LAYOUT CONTROL FUNCTIONS =====
function handleLayoutChange(event) {
  const button = event.currentTarget;
  const layout = button.dataset.layout;
  
  document.querySelectorAll('.view-control-btn').forEach(btn => {
    btn.classList.remove('active');
  });
  button.classList.add('active');
  
  elements.contentArea.classList.remove('layout-left', 'layout-top', 'layout-right');
  elements.contentArea.classList.add(`layout-${layout}`);
}

// ===== UTILITY FUNCTIONS =====
function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// ===== RESIZE FUNCTIONALITY =====
function setupResizeHandlers() {
  let isResizing = false;
  let currentPanel = null;
  let startY = 0;
  let startX = 0;
  let startHeights = [];
  let startWidth = 0;
  
  // Vertical resize for result panels
  document.addEventListener('mousedown', (e) => {
    const panel = e.target.closest('.panel-result');
    if (!panel) return;
    
    const rect = panel.getBoundingClientRect();
    const isNearBottom = e.clientY > rect.bottom - 10;
    
    if (isNearBottom && state.currentStage !== 'initial') {
      isResizing = true;
      currentPanel = panel;
      startY = e.clientY;
      
      // Get all result panels
      const allResultPanels = [
        elements.lexicalPanel,
        elements.syntaxPanel,
        elements.semanticPanel
      ];
      
      startHeights = allResultPanels.map(p => p.offsetHeight);
      
      e.preventDefault();
      document.body.style.cursor = 'row-resize';
    }
  });
  
  // Horizontal resize for file panel
  document.addEventListener('mousedown', (e) => {
    const panel = e.target.closest('.panel-file');
    if (!panel || isResizing) return;
    
    const rect = panel.getBoundingClientRect();
    const layout = elements.contentArea.classList.contains('layout-left') ? 'left' : 
                   elements.contentArea.classList.contains('layout-right') ? 'right' : null;
    
    let isNearEdge = false;
    if (layout === 'left') {
      isNearEdge = e.clientX > rect.right - 10;
    } else if (layout === 'right') {
      isNearEdge = e.clientX < rect.left + 10;
    }
    
    if (isNearEdge && state.currentStage !== 'initial') {
      isResizing = true;
      currentPanel = panel;
      startX = e.clientX;
      startWidth = panel.offsetWidth;
      
      e.preventDefault();
      document.body.style.cursor = 'col-resize';
    }
  });
  
  document.addEventListener('mousemove', (e) => {
    if (!isResizing || !currentPanel) return;
    
    if (currentPanel.classList.contains('panel-result')) {
      // Vertical resize logic
      const deltaY = e.clientY - startY;
      const panelIndex = [elements.lexicalPanel, elements.syntaxPanel, elements.semanticPanel]
        .indexOf(currentPanel);
      
      if (panelIndex === -1 || panelIndex === 2) return; // Can't resize last panel
      
      const allResultPanels = [
        elements.lexicalPanel,
        elements.syntaxPanel,
        elements.semanticPanel
      ];
      
      const newHeight = startHeights[panelIndex] + deltaY;
      const nextNewHeight = startHeights[panelIndex + 1] - deltaY;
      
      // Ensure minimum heights
      if (newHeight >= 150 && nextNewHeight >= 150) {
        allResultPanels[panelIndex].style.height = newHeight + 'px';
        allResultPanels[panelIndex + 1].style.height = nextNewHeight + 'px';
      }
      
    } else if (currentPanel.classList.contains('panel-file')) {
      // Horizontal resize logic
      const layout = elements.contentArea.classList.contains('layout-left') ? 'left' : 'right';
      const deltaX = layout === 'left' ? (e.clientX - startX) : (startX - e.clientX);
      
      const newFileWidth = startWidth + deltaX;
      const resultPanels = [elements.lexicalPanel, elements.syntaxPanel, elements.semanticPanel];
      
      // Calculate total available width
      const contentWidth = elements.contentArea.offsetWidth;
      const gap = 16; // spacing-md
      const totalGaps = gap; // one gap between file and results
      const availableWidth = contentWidth - totalGaps;
      
      const newResultWidth = availableWidth - newFileWidth;
      
      // Ensure minimum widths
      if (newFileWidth >= 300 && newResultWidth >= 200) {
        currentPanel.style.width = newFileWidth + 'px';
        resultPanels.forEach(panel => {
          panel.style.width = newResultWidth + 'px';
        });
      }
    }
  });
  
  document.addEventListener('mouseup', () => {
    if (isResizing) {
      isResizing = false;
      currentPanel = null;
      document.body.style.cursor = '';
    }
  });
}

// ===== START APPLICATION =====
document.addEventListener('DOMContentLoaded', init);