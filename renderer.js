const { ipcRenderer } = require('electron');

// State
let layers = [];
let activeLayers = [];
let currentCategory = 'all';

// DOM Elements
const loadBtn = document.getElementById('loadBtn');
const saveBtn = document.getElementById('saveBtn');
const exportBtn = document.getElementById('exportBtn');
const generateAllBtn = document.getElementById('generateAllBtn');
const testBtn = document.getElementById('testBtn');
const customTestBtn = document.getElementById('customTestBtn');
const debugBtn = document.getElementById('debugBtn');
const clearCanvas = document.getElementById('clearCanvas');
const layerList = document.getElementById('layerList');
const activeLayers_el = document.getElementById('activeLayers');
const canvas = document.getElementById('canvas');
const attributesList = document.getElementById('attributesList');
const viewBoxInput = document.getElementById('viewBox');

// Event Listeners
loadBtn.addEventListener('click', loadSVGLayers);
saveBtn.addEventListener('click', saveCurrentSVG);
exportBtn.addEventListener('click', exportCollection);
generateAllBtn.addEventListener('click', generateAllCombinations);
testBtn.addEventListener('click', testGeneration);
customTestBtn.addEventListener('click', customTestGeneration);
debugBtn.addEventListener('click', debugColorDetection);
clearCanvas.addEventListener('click', clearAllLayers);

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', (e) => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    e.target.classList.add('active');
    currentCategory = e.target.dataset.category;
    renderLayerLibrary();
  });
});

viewBoxInput.addEventListener('change', updateCanvas);

// Functions
function validateColorDistribution() {
  const categories = ['main', 'page1', 'page2', 'page3', 'page4', 'page5', 'page6'];
  const requiredColors = ['red', 'green', 'blue', 'cyan', 'magenta', 'yellow', 'grey'];
  const validation = { 
    valid: true, 
    issues: [],
    details: {}
  };
  
  console.log('=== COLOR DISTRIBUTION VALIDATION ===');
  
  categories.forEach(cat => {
    const categoryLayers = layers.filter(l => l.category === cat);
    const layerDetails = categoryLayers.map(l => ({ filename: l.name, color: l.color }));
    const detectedColors = categoryLayers.map(l => l.color);
    const uniqueColors = [...new Set(detectedColors)];
    
    // Build details object
    validation.details[cat] = {
      layers: layerDetails,
      missingColors: [],
      duplicateColors: [],
      undetectedFiles: []
    };
    
    // Log per-layer validation with specific filenames
    const layerList = categoryLayers.map(l => `${l.name}.svg (${l.color})`).join(', ');
    console.log(`${cat}: ${layerList}`);
    
    // Check for missing colors
    const missingColors = requiredColors.filter(c => !uniqueColors.includes(c));
    if (missingColors.length > 0) {
      validation.valid = false;
      validation.details[cat].missingColors = missingColors;
      validation.issues.push(`${cat} missing colors: ${missingColors.join(', ')} (has ${uniqueColors.length}/7 colors)`);
    }
    
    // Check for duplicate colors with specific filenames
    const colorCounts = {};
    detectedColors.forEach(c => {
      colorCounts[c] = (colorCounts[c] || 0) + 1;
    });
    
    Object.keys(colorCounts).forEach(color => {
      if (colorCounts[color] > 1) {
        const duplicateFiles = categoryLayers.filter(l => l.color === color).map(l => l.name + '.svg');
        validation.valid = false;
        validation.details[cat].duplicateColors.push({ color, files: duplicateFiles });
        validation.issues.push(`${cat} has duplicate ${color}: ${duplicateFiles.join(', ')}`);
      }
    });
    
    // Check for 'none' colors with specific filenames
    const noneFiles = categoryLayers.filter(l => l.color === 'none').map(l => l.name + '.svg');
    if (noneFiles.length > 0) {
      validation.valid = false;
      validation.details[cat].undetectedFiles = noneFiles;
      validation.issues.push(`${cat} has ${noneFiles.length} layers with undetected colors: ${noneFiles.join(', ')}\n  → Use format: page1b.svg, page1_red.svg, page1-blue.svg`);
    }
  });
  
  return validation;
}

async function loadSVGLayers() {
  const files = await ipcRenderer.invoke('load-svg');
  if (files) {
    console.group('=== LOADING SVG FILES ===');
    
    let successCount = 0;
    let failedCount = 0;
    const failedFiles = [];
    
    files.forEach(file => {
      const category = extractCategory(file.name);
      const color = extractColor(file.name);
      
      // Detailed per-file logging
      const status = color !== 'none' ? '✅' : '❌';
      console.log(`Loading: ${file.name} → Category: ${category}, Color: ${color} ${status}`);
      
      if (color !== 'none') {
        successCount++;
      } else {
        failedCount++;
        failedFiles.push(file.name);
      }
      
      // Auto-detect viewBox from first SVG if not set
      if (layers.length === 0) {
        const viewBoxMatch = file.content.match(/viewBox=["']([^"']+)["']/i);
        if (viewBoxMatch) {
          viewBoxInput.value = viewBoxMatch[1];
          console.log(`Auto-detected viewBox: ${viewBoxMatch[1]}`);
        }
      }
      
      layers.push({
        id: Date.now() + Math.random(),
        name: file.name.replace('.svg', ''),
        content: file.content,
        category: category,
        color: color,
        path: file.path
      });
    });
    
    // Summary log after all files are loaded
    console.log('\n=== LOADING SUMMARY ===');
    console.log(`Total files loaded: ${files.length}`);
    console.log(`Successfully detected colors: ${successCount}`);
    console.log(`Failed detections: ${failedCount}`);
    if (failedFiles.length > 0) {
      console.log(`Files with failed color detection:`);
      failedFiles.forEach(f => console.log(`  - ${f}`));
    }
    
    console.groupEnd();
    
    // Validate color distribution
    const validation = validateColorDistribution();
    if (!validation.valid) {
      // Structured alert message grouped by category
      let alertMessage = '⚠️ Color Detection Issues:\n\n';
      
      const categories = ['main', 'page1', 'page2', 'page3', 'page4', 'page5', 'page6'];
      categories.forEach(cat => {
        const details = validation.details[cat];
        if (details && (details.missingColors.length > 0 || details.duplicateColors.length > 0 || details.undetectedFiles.length > 0)) {
          alertMessage += `📁 ${cat.toUpperCase()}:\n`;
          
          if (details.undetectedFiles.length > 0) {
            alertMessage += `  ❌ Undetected colors: ${details.undetectedFiles.join(', ')}\n`;
          }
          
          if (details.missingColors.length > 0) {
            alertMessage += `  ⚠️ Missing: ${details.missingColors.join(', ')}\n`;
          }
          
          if (details.duplicateColors.length > 0) {
            details.duplicateColors.forEach(dup => {
              alertMessage += `  🔄 Duplicate ${dup.color}: ${dup.files.join(', ')}\n`;
            });
          }
          
          alertMessage += '\n';
        }
      });
      
      alertMessage += '💡 Next Steps:\n';
      alertMessage += '• Use format: page1b.svg, page1_red.svg, page1-blue.svg\n';
      alertMessage += '• Color codes: r/red, g/green, b/blue, c/cyan, m/magenta, y/yellow, grey\n';
      alertMessage += '• Each category needs exactly 7 unique colors\n';
      alertMessage += '• Click "Debug Colors" for detailed analysis';
      
      alert(alertMessage);
    } else {
      console.log('✅ All colors validated successfully!');
    }
    
    renderLayerLibrary();
  }
}

function extractCategory(fileName) {
  const lower = fileName.toLowerCase().replace('.svg', '');
  
  // Check for main page with color variants (mainr, mainb, maing, etc.)
  if (lower.startsWith('main')) return 'main';
  
  // Check for page1-6 with color variants
  if (lower.match(/page[1-6]/)) {
    return lower.match(/page[1-6]/)[0];
  }
  
  return 'other';
}

function extractColor(fileName) {
  const lower = fileName.toLowerCase().replace('.svg', '');
  
  // Pattern matching order for better reliability:
  // 1. Full color names with delimiters
  // 2. Full color names without delimiters
  // 3. Single-letter codes with delimiters
  // 4. Single-letter codes without delimiters
  
  // Check full color names with delimiters first
  if (lower.match(/[_\-\s](grey|gray)$/i)) return 'grey';
  if (lower.match(/[_\-\s](magenta)$/i)) return 'magenta';
  if (lower.match(/[_\-\s](yellow)$/i)) return 'yellow';
  if (lower.match(/[_\-\s](cyan)$/i)) return 'cyan';
  if (lower.match(/[_\-\s](blue)$/i)) return 'blue';
  if (lower.match(/[_\-\s](green)$/i)) return 'green';
  if (lower.match(/[_\-\s](red)$/i)) return 'red';
  
  // Check full color names without delimiters
  if (lower.match(/(grey|gray)$/i)) return 'grey';
  if (lower.match(/(magenta)$/i)) return 'magenta';
  if (lower.match(/(yellow)$/i)) return 'yellow';
  if (lower.match(/(cyan)$/i)) return 'cyan';
  if (lower.match(/(blue)$/i)) return 'blue';
  if (lower.match(/(green)$/i)) return 'green';
  if (lower.match(/(red)$/i)) return 'red';
  
  // Check single-letter codes with delimiters
  if (lower.match(/[_\-\s]m$/i)) return 'magenta';
  if (lower.match(/[_\-\s]y$/i)) return 'yellow';
  if (lower.match(/[_\-\s]c$/i)) return 'cyan';
  if (lower.match(/[_\-\s]b$/i)) return 'blue';
  if (lower.match(/[_\-\s]g$/i)) return 'green';
  if (lower.match(/[_\-\s]r$/i)) return 'red';
  
  // Check single-letter codes without delimiters (at end of string)
  if (lower.match(/m$/i)) return 'magenta';
  if (lower.match(/y$/i)) return 'yellow';
  if (lower.match(/c$/i)) return 'cyan';
  if (lower.match(/b$/i)) return 'blue';
  if (lower.match(/g$/i)) return 'green';
  if (lower.match(/r$/i)) return 'red';
  
  // Fallback: check for color codes anywhere in filename if end-of-string matching fails
  if (lower.includes('grey') || lower.includes('gray')) return 'grey';
  if (lower.includes('magenta')) return 'magenta';
  if (lower.includes('yellow')) return 'yellow';
  if (lower.includes('cyan')) return 'cyan';
  if (lower.includes('blue')) return 'blue';
  if (lower.includes('green')) return 'green';
  if (lower.includes('red')) return 'red';
  
  return 'none';
}

function renderLayerLibrary() {
  if (layers.length === 0) {
    layerList.innerHTML = '<div class="empty-state">No layers loaded. Click "Load SVG Layers" to begin.</div>';
    return;
  }
  
  const categories = ['main', 'page1', 'page2', 'page3', 'page4', 'page5', 'page6'];
  const requiredColors = ['red', 'green', 'blue', 'cyan', 'magenta', 'yellow', 'grey'];
  
  if (currentCategory === 'all') {
    // Show all categories grouped
    let html = '';
    categories.forEach(cat => {
      const categoryLayers = layers.filter(l => l.category === cat);
      if (categoryLayers.length > 0) {
        const detectedColors = [...new Set(categoryLayers.map(l => l.color).filter(c => c !== 'none'))];
        const colorCount = `${detectedColors.length}/7 colors`;
        const colorStatus = detectedColors.length === 7 ? '✅' : '⚠️';
        
        html += `
          <div class="category-section">
            <div class="category-header">${cat.toUpperCase()} ${colorStatus} ${colorCount}</div>
            <div class="category-layers">
              ${categoryLayers.map(layer => `
                <div class="layer-item" data-id="${layer.id}">
                  <div class="layer-name">${layer.name}</div>
                  ${layer.color !== 'none' ? `<span class="layer-color layer-color-${layer.color}">${layer.color}</span>` : '<span class="layer-color layer-color-none">unknown</span>'}
                </div>
              `).join('')}
            </div>
          </div>
        `;
      }
    });
    layerList.innerHTML = html || '<div class="empty-state">No layers loaded.</div>';
  } else {
    // Show single category
    const filtered = layers.filter(l => l.category === currentCategory);
    if (filtered.length === 0) {
      layerList.innerHTML = '<div class="empty-state">No layers in this category.</div>';
      return;
    }
    
    const detectedColors = [...new Set(filtered.map(l => l.color).filter(c => c !== 'none'))];
    const colorCount = `${detectedColors.length}/7 colors`;
    
    layerList.innerHTML = `
      <div class="category-section">
        <div class="category-header">${currentCategory.toUpperCase()} - ${colorCount}</div>
        <div class="category-layers">
          ${filtered.map(layer => `
            <div class="layer-item" data-id="${layer.id}">
              <div class="layer-name">${layer.name}</div>
              ${layer.color !== 'none' ? `<span class="layer-color layer-color-${layer.color}">${layer.color}</span>` : '<span class="layer-color layer-color-none">unknown</span>'}
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }
  
  document.querySelectorAll('.layer-item').forEach(item => {
    item.addEventListener('click', () => {
      const layerId = parseFloat(item.dataset.id);
      addLayerToCanvas(layerId);
    });
  });
}

function getColorUsageStatus() {
  const used = activeLayers.map(l => ({
    color: l.color,
    category: l.category,
    layerName: l.name
  }));
  
  const allColors = ['red', 'green', 'blue', 'cyan', 'magenta', 'yellow', 'grey'];
  const usedColors = used.map(u => u.color);
  const available = allColors.filter(c => !usedColors.includes(c));
  
  // Check for conflicts (same color used multiple times)
  const conflicts = [];
  const colorCounts = {};
  used.forEach(u => {
    if (!colorCounts[u.color]) {
      colorCounts[u.color] = [];
    }
    colorCounts[u.color].push(u);
  });
  
  Object.keys(colorCounts).forEach(color => {
    if (colorCounts[color].length > 1) {
      conflicts.push({
        color: color,
        layers: colorCounts[color]
      });
    }
  });
  
  return { used, available, conflicts };
}

function addLayerToCanvas(layerId) {
  const layer = layers.find(l => l.id === layerId);
  if (!layer) return;
  
  // Validate 'none' colors
  if (layer.color === 'none') {
    alert(`⚠️ Cannot Add Layer\n\nThe layer "${layer.name}.svg" has an undetected color.\n\n💡 Suggestions:\n• Check filename format: page1b.svg, page1_red.svg, page1-blue.svg\n• Color codes: r/red, g/green, b/blue, c/cyan, m/magenta, y/yellow, grey\n• Click "Debug Colors" to see detection results\n\nLayers with undetected colors cannot be added to prevent incomplete NFTs.`);
    return;
  }
  
  // Check if we're replacing an existing layer from the same category
  const existingIndex = activeLayers.findIndex(l => l.category === layer.category);
  const existingLayer = existingIndex !== -1 ? activeLayers[existingIndex] : null;
  
  // For manual composition, allow any color combinations
  // The color uniqueness rule only applies to generated NFTs, not manual canvas composition
  
  if (existingLayer) {
    console.log(`Replacing ${existingLayer.name} (${existingLayer.color}) with ${layer.name} (${layer.color}) in ${layer.category}`);
    
    // Replace existing layer from same category, preserving transforms
    activeLayers[existingIndex] = { 
      ...layer, 
      zIndex: activeLayers[existingIndex].zIndex,
      scale: activeLayers[existingIndex].scale || 1,
      offsetX: activeLayers[existingIndex].offsetX || 0,
      offsetY: activeLayers[existingIndex].offsetY || 0
    };
  } else {
    // Add new layer with default transforms
    activeLayers.push({ 
      ...layer, 
      zIndex: activeLayers.length,
      scale: 1,
      offsetX: 0,
      offsetY: 0
    });
  }
  
  // Log success with color usage
  const colorStatus = getColorUsageStatus();
  console.log(`✅ Layer added: ${layer.category} → ${layer.name}.svg (${layer.color})`);
  console.log(`Used: ${colorStatus.used.map(u => u.color).join(', ')} | Available: ${colorStatus.available.join(', ')}`);
  
  updateCanvas();
  renderActiveLayers();
  renderAttributes();
}

function renderActiveLayers() {
  if (activeLayers.length === 0) {
    activeLayers_el.innerHTML = '<div class="empty-state">No active layers</div>';
    return;
  }
  
  const sorted = [...activeLayers].sort((a, b) => b.zIndex - a.zIndex);
  
  activeLayers_el.innerHTML = sorted.map(layer => `
    <div class="active-layer-item" data-layer-id="${layer.id}">
      <div class="active-layer-header">
        <strong>${layer.name}</strong>
        <div class="layer-controls">
          <button onclick="moveLayer(${layer.id}, 'up')">↑</button>
          <button onclick="moveLayer(${layer.id}, 'down')">↓</button>
          <button class="remove-btn" onclick="removeLayer(${layer.id})">✕</button>
        </div>
      </div>
      <div style="font-size: 0.8rem; color: #888;">${layer.category}</div>
      <div class="transform-controls">
        <label>
          Scale: <input type="number" step="0.1" min="0.1" max="3" value="${layer.scale || 1}" 
                        onchange="updateLayerTransform(${layer.id}, 'scale', this.value)" 
                        style="width: 60px;">
        </label>
        <label>
          X: <input type="number" step="10" value="${layer.offsetX || 0}" 
                    onchange="updateLayerTransform(${layer.id}, 'offsetX', this.value)"
                    style="width: 60px;">
        </label>
        <label>
          Y: <input type="number" step="10" value="${layer.offsetY || 0}" 
                    onchange="updateLayerTransform(${layer.id}, 'offsetY', this.value)"
                    style="width: 60px;">
        </label>
      </div>
    </div>
  `).join('');
}

function moveLayer(layerId, direction) {
  const index = activeLayers.findIndex(l => l.id === layerId);
  if (index === -1) return;
  
  const newIndex = direction === 'up' ? index + 1 : index - 1;
  if (newIndex < 0 || newIndex >= activeLayers.length) return;
  
  [activeLayers[index], activeLayers[newIndex]] = [activeLayers[newIndex], activeLayers[index]];
  [activeLayers[index].zIndex, activeLayers[newIndex].zIndex] = [activeLayers[newIndex].zIndex, activeLayers[index].zIndex];
  
  updateCanvas();
  renderActiveLayers();
}

function removeLayer(layerId) {
  activeLayers = activeLayers.filter(l => l.id !== layerId);
  updateCanvas();
  renderActiveLayers();
  renderAttributes();
}

function clearAllLayers() {
  activeLayers = [];
  updateCanvas();
  renderActiveLayers();
  renderAttributes();
}

function updateLayerTransform(layerId, property, value) {
  const layer = activeLayers.find(l => l.id === layerId);
  if (!layer) return;
  
  if (property === 'scale') {
    layer.scale = parseFloat(value) || 1;
  } else if (property === 'offsetX') {
    layer.offsetX = parseFloat(value) || 0;
  } else if (property === 'offsetY') {
    layer.offsetY = parseFloat(value) || 0;
  }
  
  updateCanvas();
}

function updateCanvas() {
  if (activeLayers.length === 0) {
    canvas.innerHTML = '<div class="empty-state">Add layers to start composing</div>';
    return;
  }
  
  const viewBox = viewBoxInput.value || '0 0 1000 1000';
  const sorted = [...activeLayers].sort((a, b) => a.zIndex - b.zIndex);
  
  // Flatten all layers into a single group when 7 layers are present
  const layerContent = sorted.map(layer => {
    // Extract just the inner content, preserving all attributes and structure
    let content = layer.content
      .replace(/<\?xml.*?\?>/g, '')
      .trim();
    
    // Remove outer SVG tags but keep everything inside
    content = content.replace(/<svg[^>]*>/i, '').replace(/<\/svg>/i, '');
    
    // Apply transform if scale or offset is set
    const scale = layer.scale || 1;
    const offsetX = layer.offsetX || 0;
    const offsetY = layer.offsetY || 0;
    const hasTransform = scale !== 1 || offsetX !== 0 || offsetY !== 0;
    
    if (hasTransform) {
      return `<g transform="translate(${offsetX}, ${offsetY}) scale(${scale})">${content}</g>`;
    }
    
    return content;
  }).join('\n');
  
  const combinedSVG = activeLayers.length >= 7 
    ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">
        <g id="flattened-nft">${layerContent}</g>
      </svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">
        ${sorted.map((layer, idx) => {
          let content = layer.content
            .replace(/<\?xml.*?\?>/g, '')
            .trim();
          content = content.replace(/<svg[^>]*>/i, '').replace(/<\/svg>/i, '');
          
          const scale = layer.scale || 1;
          const offsetX = layer.offsetX || 0;
          const offsetY = layer.offsetY || 0;
          const hasTransform = scale !== 1 || offsetX !== 0 || offsetY !== 0;
          
          if (hasTransform) {
            return `<g id="layer-${idx}" transform="translate(${offsetX}, ${offsetY}) scale(${scale})">${content}</g>`;
          }
          
          return `<g id="layer-${idx}">${content}</g>`;
        }).join('\n')}
      </svg>`;
  
  canvas.innerHTML = combinedSVG;
  
  // Show flattened indicator
  if (activeLayers.length >= 7) {
    showFlattenedIndicator();
  } else {
    hideFlattenedIndicator();
  }
}

function showFlattenedIndicator() {
  let indicator = document.getElementById('flattenedIndicator');
  if (!indicator) {
    indicator = document.createElement('div');
    indicator.id = 'flattenedIndicator';
    indicator.className = 'flattened-indicator';
    indicator.textContent = '🔒 Flattened - Layers merged into solid SVG';
    document.querySelector('.canvas-header').appendChild(indicator);
  }
}

function hideFlattenedIndicator() {
  const indicator = document.getElementById('flattenedIndicator');
  if (indicator) {
    indicator.remove();
  }
}

function renderAttributes() {
  if (activeLayers.length === 0) {
    attributesList.innerHTML = '<div class="empty-state">No attributes</div>';
    return;
  }
  
  attributesList.innerHTML = activeLayers.map(layer => `
    <div class="attribute-item">
      <span class="attribute-trait">${layer.category}</span>
      <span class="attribute-value">${layer.name}</span>
    </div>
  `).join('');
}

async function saveCurrentSVG() {
  if (activeLayers.length === 0) {
    alert('No layers to save!');
    return;
  }
  
  const svgElement = canvas.querySelector('svg');
  if (!svgElement) return;
  
  const svgContent = svgElement.outerHTML;
  const saved = await ipcRenderer.invoke('save-svg', svgContent, 'nft-output.svg');
  
  if (saved) {
    alert('SVG saved successfully!');
  }
}

async function customTestGeneration() {
  console.log('Custom Test button clicked!');
  
  const countInput = prompt('How many NFTs do you want to generate?\n\n(Max: 5040)', '50');
  if (!countInput) {
    console.log('User cancelled prompt');
    return;
  }
  
  console.log(`User entered: ${countInput}`);
  
  const count = parseInt(countInput);
  if (isNaN(count) || count < 1 || count > 5040) {
    alert('Please enter a number between 1 and 5040');
    return;
  }
  
  console.log(`Parsed count: ${count}`);
  
  // Validate before generation
  const validation = validateColorDistribution();
  if (!validation.valid) {
    alert(`❌ Cannot generate - color validation failed:\n\n${validation.issues.join('\n')}`);
    return;
  }
  
  // Group layers by category (main, page1-6)
  const categories = ['main', 'page1', 'page2', 'page3', 'page4', 'page5', 'page6'];
  const layersByCategory = {};
  
  categories.forEach(cat => {
    layersByCategory[cat] = layers.filter(l => l.category === cat && l.color !== 'none');
  });
  
  // Check if we have exactly 7 categories with layers
  const categoriesWithLayers = categories.filter(cat => layersByCategory[cat].length > 0);
  
  if (categoriesWithLayers.length !== 7) {
    alert(`You need all 7 pages (main + page1-6). Currently have: ${categoriesWithLayers.join(', ')}`);
    return;
  }
  
  // Debug: Show what colors are detected for each category
  console.log('=== CUSTOM TEST GENERATION - COLOR MAPPING ===');
  categories.forEach(cat => {
    const colors = layersByCategory[cat].map(l => `${l.name}: ${l.color}`).join(', ');
    console.log(`${cat}: ${colors}`);
  });
  
  // CRITICAL: Verify each category has exactly 7 unique colors
  console.log('\n=== VALIDATING LAYER AVAILABILITY ===');
  let validationFailed = false;
  categories.forEach(cat => {
    const catLayers = layersByCategory[cat];
    const uniqueColors = [...new Set(catLayers.map(l => l.color))];
    const colorOrder = ['red', 'green', 'blue', 'cyan', 'magenta', 'yellow', 'grey'];
    const missingColors = colorOrder.filter(c => !uniqueColors.includes(c));
    
    console.log(`${cat}: ${uniqueColors.length}/7 unique colors`);
    if (uniqueColors.length !== 7) {
      console.error(`  ❌ Missing colors: ${missingColors.join(', ')}`);
      validationFailed = true;
    }
    
    // Check for duplicates
    const colorCounts = {};
    catLayers.forEach(l => {
      colorCounts[l.color] = (colorCounts[l.color] || 0) + 1;
    });
    Object.entries(colorCounts).forEach(([color, count]) => {
      if (count > 1) {
        console.error(`  ❌ Duplicate ${color}: ${count} layers`);
        validationFailed = true;
      }
    });
  });
  
  if (validationFailed) {
    alert('❌ Layer validation failed! Each category must have exactly 7 unique colors.\n\nCheck console for details.');
    return;
  }
  console.log('✅ All categories have exactly 7 unique colors');
  
  // Generate permutations
  const colorOrder = ['red', 'green', 'blue', 'cyan', 'magenta', 'yellow', 'grey'];
  const allPermutations = getPermutations(colorOrder);
  const selectedPermutations = allPermutations.slice(0, count);
  
  console.log(`\n=== GENERATING ${count} NFTs ===`);
  console.log(`Total possible permutations: ${allPermutations.length}`);
  console.log(`Generating first ${selectedPermutations.length} permutations`);
  
  const collection = [];
  const usedSignatures = new Set(); // Track used color combinations to prevent duplicates
  
  selectedPermutations.forEach((colorPerm, index) => {
    const viewBox = viewBoxInput.value || '0 0 1000 1000';
    
    // Build combo: for each page, pick the layer matching the color in this permutation
    const combo = [];
    let hasError = false;
    
    categories.forEach((cat, catIndex) => {
      const targetColor = colorPerm[catIndex];
      const found = layersByCategory[cat].find(l => l.color === targetColor);
      
      if (!found) {
        console.error(`NFT #${index + 1}: ${cat} needs ${targetColor} - NOT FOUND!`);
        hasError = true;
      } else {
        combo.push(found);
      }
    });
    
    // Skip incomplete NFTs
    if (hasError || combo.length !== 7) {
      console.warn(`⚠️ Skipping NFT #${index + 1} - incomplete (${combo.length}/7 layers)`);
      return;
    }
    
    // Verify no color repeats
    const usedColors = combo.map(l => l.color);
    const uniqueColors = [...new Set(usedColors)];
    
    if (uniqueColors.length !== 7) {
      console.error(`❌ NFT #${index + 1} has color repeats!`);
      console.error(`  Used: ${usedColors.join(', ')}`);
      return;
    }
    
    // Create signature to check for duplicates
    const signature = usedColors.join('-');
    
    if (usedSignatures.has(signature)) {
      console.error(`❌ NFT #${index + 1} is a DUPLICATE! Signature: ${signature}`);
      return;
    }
    
    usedSignatures.add(signature);
    
    const layerContent = combo.map(layer => {
      const content = layer.content
        .replace(/<\?xml.*?\?>/g, '')
        .trim()
        .replace(/<svg[^>]*>/i, '')
        .replace(/<\/svg>/i, '');
      return content;
    }).join('\n');
    
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">
      <g id="flattened-nft">${layerContent}</g>
    </svg>`;
    
    collection.push({
      name: `NFT #${index + 1}`,
      svg: svg,
      attributes: combo.map(l => ({
        trait_type: l.category,
        value: l.color
      })),
      colors: usedColors,
      sources: combo.map(l => l.name),
      signature: signature
    });
    
    // Progress logging every 100 NFTs
    if ((index + 1) % 100 === 0) {
      console.log(`Progress: ${index + 1}/${selectedPermutations.length} processed, ${collection.length} valid`);
    }
  });
  
  if (collection.length === 0) {
    alert('❌ No valid NFTs generated. Check console for errors.');
    return;
  }
  
  // STRICT UNIQUENESS VERIFICATION
  console.log('\n=== STRICT UNIQUENESS VERIFICATION ===');
  const signatures = collection.map(nft => nft.signature);
  const uniqueSignatures = [...new Set(signatures)];
  
  console.log(`Generated: ${collection.length} NFTs`);
  console.log(`Unique combinations: ${uniqueSignatures.length}`);
  console.log(`Duplicates found: ${collection.length - uniqueSignatures.length}`);
  
  if (uniqueSignatures.length !== collection.length) {
    console.error('❌ CRITICAL ERROR: Duplicate NFTs detected!');
    
    // Find and log duplicates
    const signatureCounts = {};
    signatures.forEach((sig, i) => {
      if (!signatureCounts[sig]) signatureCounts[sig] = [];
      signatureCounts[sig].push(i + 1);
    });
    
    Object.entries(signatureCounts).forEach(([sig, indices]) => {
      if (indices.length > 1) {
        console.error(`  Duplicate signature "${sig}" found in NFTs: ${indices.join(', ')}`);
      }
    });
    
    alert(`❌ ERROR: Found ${collection.length - uniqueSignatures.length} duplicate NFTs!\n\nCheck console for details. Generation aborted.`);
    return;
  }
  
  console.log('✅ VERIFICATION PASSED: All NFTs are unique!');
  
  // Show sample combinations
  console.log('\n=== SAMPLE NFT COLOR COMBINATIONS ===');
  collection.slice(0, Math.min(5, collection.length)).forEach((nft, i) => {
    console.log(`NFT #${i + 1}: ${nft.colors.join(', ')}`);
  });
  
  const outputDir = await ipcRenderer.invoke('export-collection', collection);
  
  if (outputDir) {
    alert(`✅ ${collection.length} NFTs exported to: ${outputDir}\n\n✓ All NFTs verified unique\n✓ No color repeats\n✓ Each uses all 7 colors exactly once\n\nCheck console for detailed verification.`);
  }
}

async function testGeneration() {
  // Validate before generation
  const validation = validateColorDistribution();
  if (!validation.valid) {
    alert(`❌ Cannot generate - color validation failed:\n\n${validation.issues.join('\n')}`);
    return;
  }
  
  // Group layers by category (main, page1-6)
  const categories = ['main', 'page1', 'page2', 'page3', 'page4', 'page5', 'page6'];
  const layersByCategory = {};
  
  categories.forEach(cat => {
    layersByCategory[cat] = layers.filter(l => l.category === cat && l.color !== 'none');
  });
  
  // Check if we have exactly 7 categories with layers
  const categoriesWithLayers = categories.filter(cat => layersByCategory[cat].length > 0);
  
  if (categoriesWithLayers.length !== 7) {
    alert(`You need all 7 pages (main + page1-6). Currently have: ${categoriesWithLayers.join(', ')}`);
    return;
  }
  
  // Debug: Show what colors are detected for each category
  console.log('=== TEST GENERATION - COLOR MAPPING ===');
  categories.forEach(cat => {
    const colors = layersByCategory[cat].map(l => `${l.name}: ${l.color}`).join(', ');
    console.log(`${cat}: ${colors}`);
  });
  
  // CRITICAL: Verify each category has exactly 7 unique colors
  console.log('\n=== VALIDATING LAYER AVAILABILITY ===');
  let validationFailed = false;
  categories.forEach(cat => {
    const catLayers = layersByCategory[cat];
    const uniqueColors = [...new Set(catLayers.map(l => l.color))];
    const colorOrder = ['red', 'green', 'blue', 'cyan', 'magenta', 'yellow', 'grey'];
    const missingColors = colorOrder.filter(c => !uniqueColors.includes(c));
    
    console.log(`${cat}: ${uniqueColors.length}/7 unique colors`);
    if (uniqueColors.length !== 7) {
      console.error(`  ❌ Missing colors: ${missingColors.join(', ')}`);
      validationFailed = true;
    }
    
    // Check for duplicates
    const colorCounts = {};
    catLayers.forEach(l => {
      colorCounts[l.color] = (colorCounts[l.color] || 0) + 1;
    });
    Object.entries(colorCounts).forEach(([color, count]) => {
      if (count > 1) {
        console.error(`  ❌ Duplicate ${color}: ${count} layers`);
        validationFailed = true;
      }
    });
  });
  
  if (validationFailed) {
    alert('❌ Layer validation failed! Each category must have exactly 7 unique colors.\n\nCheck console for details.');
    return;
  }
  console.log('✅ All categories have exactly 7 unique colors');
  
  // Generate only first 10 permutations for testing
  const colorOrder = ['red', 'green', 'blue', 'cyan', 'magenta', 'yellow', 'grey'];
  const allPermutations = getPermutations(colorOrder);
  const testPermutations = allPermutations.slice(0, 10);
  
  console.log('\n=== PERMUTATIONS TO TEST ===');
  console.log(`Total permutations available: ${allPermutations.length}`);
  console.log(`Testing first: ${testPermutations.length}`);
  testPermutations.forEach((perm, i) => {
    console.log(`Permutation ${i + 1}: ${perm.join(', ')}`);
  });
  
  // Verify permutations are unique
  const permSignatures = testPermutations.map(p => p.join('-'));
  const uniquePermSigs = new Set(permSignatures);
  if (permSignatures.length !== uniquePermSigs.size) {
    console.error('❌ CRITICAL: Test permutations contain duplicates!');
  } else {
    console.log('✅ All test permutations are unique');
  }
  
  alert(`Generating ${testPermutations.length} test NFTs to verify no color repeats...`);
  
  const collection = [];
  
  testPermutations.forEach((colorPerm, index) => {
    const viewBox = viewBoxInput.value || '0 0 1000 1000';
    
    console.log(`\n=== NFT #${index + 1} - Target Colors: ${colorPerm.join(', ')} ===`);
    
    // Build combo: for each page, pick the layer matching the color in this permutation
    const combo = [];
    let hasError = false;
    
    categories.forEach((cat, catIndex) => {
      const targetColor = colorPerm[catIndex];
      const availableLayers = layersByCategory[cat];
      const found = availableLayers.find(l => l.color === targetColor);
      
      console.log(`  ${cat}: looking for ${targetColor}`);
      console.log(`    Available: ${availableLayers.map(l => `${l.name}(${l.color})`).join(', ')}`);
      
      if (!found) {
        console.error(`    ❌ NOT FOUND!`);
        hasError = true;
      } else {
        console.log(`    ✅ Selected: ${found.name} (${found.color})`);
        combo.push(found);
      }
    });
    
    // Skip incomplete NFTs
    if (hasError || combo.length !== 7) {
      console.warn(`⚠️ Skipping NFT #${index + 1} - incomplete (${combo.length}/7 layers)`);
      return;
    }
    
    // Verify no color repeats
    const usedColors = combo.map(l => l.color);
    const uniqueColors = [...new Set(usedColors)];
    console.log(`  Final colors: ${usedColors.join(', ')}`);
    console.log(`  Unique count: ${uniqueColors.length}/7`);
    
    if (uniqueColors.length !== 7) {
      console.error(`❌ NFT #${index + 1} has color repeats!`);
      console.error(`  Used: ${usedColors.join(', ')}`);
      console.error(`  Duplicates: ${usedColors.filter((c, i) => usedColors.indexOf(c) !== i).join(', ')}`);
      return;
    }
    
    console.log(`✅ NFT #${index + 1} validated - no repeats`);
    
    const layerContent = combo.map(layer => {
      const content = layer.content
        .replace(/<\?xml.*?\?>/g, '')
        .trim()
        .replace(/<svg[^>]*>/i, '')
        .replace(/<\/svg>/i, '');
      return content;
    }).join('\n');
    
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">
      <g id="flattened-nft">${layerContent}</g>
    </svg>`;
    
    // Create detailed attributes showing color usage
    const colorList = combo.map(l => l.color).join(', ');
    
    collection.push({
      name: `Test NFT #${index + 1}`,
      svg: svg,
      attributes: combo.map(l => ({
        trait_type: l.category,
        value: l.color
      })),
      colors: usedColors,
      sources: combo.map(l => l.name)
    });
  });
  
  if (collection.length === 0) {
    alert('❌ No valid NFTs generated. Check console for errors.');
    return;
  }
  
  // Verify all NFTs are unique
  console.log('\n=== UNIQUENESS CHECK ===');
  const signatures = collection.map(nft => nft.colors.join('-'));
  const uniqueSignatures = [...new Set(signatures)];
  console.log(`Generated ${collection.length} NFTs`);
  console.log(`Unique combinations: ${uniqueSignatures.length}`);
  
  if (uniqueSignatures.length !== collection.length) {
    console.error('⚠️ WARNING: Some NFTs have identical color combinations!');
    signatures.forEach((sig, i) => {
      const duplicates = signatures.filter(s => s === sig).length;
      if (duplicates > 1) {
        console.error(`  NFT #${i + 1}: ${sig} (appears ${duplicates} times)`);
      }
    });
  } else {
    console.log('✅ All NFTs have unique color combinations');
  }
  
  // Show first 3 NFT color combinations
  console.log('\n=== SAMPLE NFT COLOR COMBINATIONS ===');
  collection.slice(0, 3).forEach((nft, i) => {
    console.log(`NFT #${i + 1}: ${nft.colors.join(', ')}`);
    console.log(`  Sources: ${nft.sources.join(', ')}`);
  });
  
  const outputDir = await ipcRenderer.invoke('export-collection', collection);
  
  if (outputDir) {
    alert(`✅ ${collection.length} test NFTs exported to: ${outputDir}\n\nEach NFT uses all 7 colors exactly once!\nCheck metadata files for color verification.\n\nUnique combinations: ${uniqueSignatures.length}/${collection.length}`);
  }
}

async function generateAllCombinations() {
  // Validate before generation
  const validation = validateColorDistribution();
  if (!validation.valid) {
    alert(`❌ Cannot generate - color validation failed:\n\n${validation.issues.join('\n')}`);
    return;
  }
  
  // Group layers by category (main, page1-6)
  const categories = ['main', 'page1', 'page2', 'page3', 'page4', 'page5', 'page6'];
  const layersByCategory = {};
  
  categories.forEach(cat => {
    layersByCategory[cat] = layers.filter(l => l.category === cat && l.color !== 'none');
  });
  
  // Check if we have exactly 7 categories with layers
  const categoriesWithLayers = categories.filter(cat => layersByCategory[cat].length > 0);
  
  if (categoriesWithLayers.length !== 7) {
    alert(`You need all 7 pages (main + page1-6). Currently have: ${categoriesWithLayers.join(', ')}`);
    return;
  }
  
  // Generate all permutations (7! = 5040)
  const colorOrder = ['red', 'green', 'blue', 'cyan', 'magenta', 'yellow', 'grey'];
  const allPermutations = getPermutations(colorOrder);
  
  // CRITICAL: Verify each category has exactly 7 unique colors
  console.log('=== VALIDATING LAYER AVAILABILITY ===');
  let validationFailed = false;
  categories.forEach(cat => {
    const catLayers = layersByCategory[cat];
    const uniqueColors = [...new Set(catLayers.map(l => l.color))];
    const missingColors = colorOrder.filter(c => !uniqueColors.includes(c));
    
    console.log(`${cat}: ${uniqueColors.length}/7 unique colors`);
    if (uniqueColors.length !== 7) {
      console.error(`  ❌ Missing colors: ${missingColors.join(', ')}`);
      validationFailed = true;
    }
    
    // Check for duplicates
    const colorCounts = {};
    catLayers.forEach(l => {
      colorCounts[l.color] = (colorCounts[l.color] || 0) + 1;
    });
    Object.entries(colorCounts).forEach(([color, count]) => {
      if (count > 1) {
        console.error(`  ❌ Duplicate ${color}: ${count} layers`);
        validationFailed = true;
      }
    });
  });
  
  if (validationFailed) {
    alert('❌ Layer validation failed! Each category must have exactly 7 unique colors.\n\nCheck console for details.');
    return;
  }
  console.log('✅ All categories have exactly 7 unique colors');
  
  const confirmed = confirm(`Generate ${allPermutations.length} unique NFTs?\n\nThis will take a few moments...`);
  if (!confirmed) return;
  
  console.log(`Starting generation of ${allPermutations.length} NFTs...`);
  
  const collection = [];
  let skipped = 0;
  
  allPermutations.forEach((colorPerm, index) => {
    const viewBox = viewBoxInput.value || '0 0 1000 1000';
    
    // Build combo: for each page, pick the layer matching the color in this permutation
    const combo = [];
    let hasError = false;
    
    categories.forEach((cat, catIndex) => {
      const targetColor = colorPerm[catIndex];
      const found = layersByCategory[cat].find(l => l.color === targetColor);
      
      if (!found) {
        hasError = true;
      } else {
        combo.push(found);
      }
    });
    
    // Skip incomplete NFTs
    if (hasError || combo.length !== 7) {
      skipped++;
      return;
    }
    
    // Verify no color repeats
    const usedColors = combo.map(l => l.color);
    const uniqueColors = [...new Set(usedColors)];
    if (uniqueColors.length !== 7) {
      skipped++;
      return;
    }
    
    const layerContent = combo.map(layer => {
      const content = layer.content
        .replace(/<\?xml.*?\?>/g, '')
        .trim()
        .replace(/<svg[^>]*>/i, '')
        .replace(/<\/svg>/i, '');
      return content;
    }).join('\n');
    
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">
      <g id="flattened-nft">${layerContent}</g>
    </svg>`;
    
    collection.push({
      name: `NFT #${index + 1}`,
      svg: svg,
      attributes: combo.map(l => ({
        trait_type: l.category,
        value: l.color
      })),
      colors: usedColors,
      sources: combo.map(l => l.name)
    });
    
    // Progress logging every 500 NFTs
    if ((index + 1) % 500 === 0) {
      console.log(`Progress: ${index + 1}/${allPermutations.length} NFTs processed...`);
    }
  });
  
  console.log(`Generation complete: ${collection.length} valid NFTs, ${skipped} skipped`);
  
  if (collection.length === 0) {
    alert('❌ No valid NFTs generated. Check console for errors.');
    return;
  }
  
  const outputDir = await ipcRenderer.invoke('export-collection', collection);
  
  if (outputDir) {
    alert(`✅ ${collection.length} NFTs exported to: ${outputDir}\n\n${skipped > 0 ? `(${skipped} incomplete NFTs were skipped)` : 'All NFTs verified - no color repeats!'}`);
  }
}

function getPermutations(array) {
  if (array.length === 0) return [[]];
  if (array.length === 1) return [array];
  
  const result = [];
  
  for (let i = 0; i < array.length; i++) {
    const current = array[i];
    const remaining = array.slice(0, i).concat(array.slice(i + 1));
    const remainingPerms = getPermutations(remaining);
    
    for (let perm of remainingPerms) {
      result.push([current].concat(perm));
    }
  }
  
  // Verify uniqueness
  const signatures = result.map(p => p.join('-'));
  const uniqueSigs = new Set(signatures);
  if (signatures.length !== uniqueSigs.size) {
    console.error('⚠️ getPermutations() generated duplicates!');
  }
  
  return result;
}

async function exportCollection() {
  if (activeLayers.length === 0) {
    alert('Create at least one composition first!');
    return;
  }
  
  const svgElement = canvas.querySelector('svg');
  if (!svgElement) return;
  
  const collection = [{
    name: 'NFT #1',
    svg: svgElement.outerHTML,
    attributes: activeLayers.map(l => ({
      trait_type: l.category,
      value: l.name
    }))
  }];
  
  const outputDir = await ipcRenderer.invoke('export-collection', collection);
  
  if (outputDir) {
    alert(`Collection exported to: ${outputDir}`);
  }
}

function debugColorDetection() {
  console.log('=== DEBUG: COLOR DETECTION ===');
  
  // Unit-like tests for delimiter coverage
  console.log('=== UNIT TESTS: Color Detection Patterns ===');
  const testCases = [
    'page1b', 'page1_b', 'page1-b', 'page1 b',
    'page1blue', 'page1_blue', 'page1-blue', 'page1 blue',
    'mainr', 'main_r', 'main-r', 'main r',
    'mainred', 'main_red', 'main-red', 'main red',
    'page2grey', 'page2_grey', 'page2-grey', 'page2 grey',
    'page3m', 'page3_m', 'page3-magenta',
    'Page1Red', 'PAGE1BLUE', 'MixedCase_Green',
    'page1_red_v2', 'main-grey-final', 'page2unknown'
  ];
  
  console.table(testCases.map(filename => ({
    filename: filename + '.svg',
    detected: extractColor(filename + '.svg')
  })));
  
  console.log('=== ACTUAL LOADED LAYERS ===');
  console.table(layers.map(l => ({
    filename: l.name,
    category: l.category,
    color: l.color,
    status: l.color === 'none' ? '❌ UNDETECTED' : '✅'
  })));
  
  const categories = ['main', 'page1', 'page2', 'page3', 'page4', 'page5', 'page6'];
  const summary = categories.map(cat => {
    const catLayers = layers.filter(l => l.category === cat);
    const colorCounts = {};
    catLayers.forEach(l => {
      colorCounts[l.color] = (colorCounts[l.color] || 0) + 1;
    });
    return { category: cat, total: catLayers.length, ...colorCounts };
  });
  
  console.log('=== COLOR COUNT BY CATEGORY ===');
  console.table(summary);
  
  // Show current color usage status from active layers
  if (activeLayers.length > 0) {
    console.log('=== CURRENT ACTIVE LAYERS COLOR USAGE ===');
    const colorStatus = getColorUsageStatus();
    console.table(colorStatus.used);
    console.log(`Available colors: ${colorStatus.available.join(', ')}`);
    if (colorStatus.conflicts.length > 0) {
      console.warn('⚠️ CONFLICTS DETECTED:');
      console.table(colorStatus.conflicts);
    }
  }
  
  // Interactive testing
  const testFilename = prompt('Test a custom filename (without .svg):\n\nExamples:\n- page1_red\n- main-blue\n- page2grey\n\nEnter filename to test:');
  if (testFilename) {
    const detectedColor = extractColor(testFilename + '.svg');
    console.log(`\n=== CUSTOM TEST ===`);
    console.log(`Filename: ${testFilename}.svg`);
    console.log(`Detected color: ${detectedColor}`);
    alert(`Test Result:\n\nFilename: ${testFilename}.svg\nDetected color: ${detectedColor}\n\nCheck console for details.`);
  }
  
  // Show in modal
  const noneCount = layers.filter(l => l.color === 'none').length;
  const message = `Debug Color Detection\n\nTotal layers: ${layers.length}\nUndetected colors: ${noneCount}\n\nSee browser console for:\n• Pattern matching unit tests\n• Loaded layers table\n• Color count by category\n• Active layer color usage\n• Custom filename testing\n\nSupported formats:\n- page1b, page1_b, page1-b, page1 b\n- page1blue, page1_blue, page1-blue\n- maingrey, main_grey, main-grey\n- Mixed case: Page1Red, PAGE1BLUE\n\nColor codes:\nr/red, g/green, b/blue\nc/cyan, m/magenta, y/yellow\ngrey/gray`;
  
  alert(message);
}

// Make functions global for onclick handlers
window.moveLayer = moveLayer;
window.removeLayer = removeLayer;
window.updateLayerTransform = updateLayerTransform;

// Initialize
renderLayerLibrary();
renderActiveLayers();
renderAttributes();
