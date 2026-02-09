const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  mainWindow.loadFile('index.html');
  
  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools();
  }
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// IPC Handlers
ipcMain.handle('load-svg', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'SVG Files', extensions: ['svg'] }]
  });
  
  if (!result.canceled) {
    const files = result.filePaths.map(filePath => ({
      path: filePath,
      name: path.basename(filePath),
      content: fs.readFileSync(filePath, 'utf-8')
    }));
    return files;
  }
  return null;
});

ipcMain.handle('save-svg', async (event, svgContent, fileName) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    defaultPath: fileName || 'nft-output.svg',
    filters: [{ name: 'SVG Files', extensions: ['svg'] }]
  });
  
  if (!result.canceled) {
    fs.writeFileSync(result.filePath, svgContent);
    return true;
  }
  return false;
});

ipcMain.handle('export-collection', async (event, collection) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory']
  });
  
  if (!result.canceled) {
    const outputDir = result.filePaths[0];
    const timestamp = new Date().toISOString();
    const summary = [];
    
    collection.forEach((item, index) => {
      const fileName = `nft-${String(index + 1).padStart(4, '0')}.svg`;
      fs.writeFileSync(path.join(outputDir, fileName), item.svg);
      
      const metadata = {
        name: item.name || `NFT #${index + 1}`,
        description: `Generated NFT with unique color combination`,
        attributes: item.attributes,
        colors: item.colors || [],
        sources: item.sources || [],
        timestamp: timestamp,
        verification: {
          uniqueColors: item.colors ? [...new Set(item.colors)].length : 0,
          noRepeats: item.colors ? item.colors.length === [...new Set(item.colors)].length : false
        }
      };
      
      fs.writeFileSync(
        path.join(outputDir, `metadata-${String(index + 1).padStart(4, '0')}.json`),
        JSON.stringify(metadata, null, 2)
      );
      
      summary.push({
        id: index + 1,
        colors: item.colors || [],
        sources: item.sources || []
      });
    });
    
    // Write summary file
    const summaryData = {
      totalNFTs: collection.length,
      timestamp: timestamp,
      verification: {
        allUnique: summary.every(s => s.colors.length === [...new Set(s.colors)].length),
        expectedPermutations: 5040
      },
      nfts: summary
    };
    
    fs.writeFileSync(
      path.join(outputDir, '_collection-summary.json'),
      JSON.stringify(summaryData, null, 2)
    );
    
    return outputDir;
  }
  return null;
});
