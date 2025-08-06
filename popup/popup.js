// popup/popup.js
document.addEventListener('DOMContentLoaded', () => {
  const limitInput = document.getElementById('limit');
  const scrapeBtn = document.getElementById('scrapeBtn');
  const statusDiv = document.getElementById('status');
  const resultArea = document.getElementById('resultArea');
  const jsonOutput = document.getElementById('jsonOutput');
  const downloadBtn = document.getElementById('downloadBtn');
  const copyBtn = document.getElementById('copyBtn');
  const saveBtn = document.getElementById('saveBtn');

  function setStatus(text, cls = '') {
    statusDiv.textContent = text;
    statusDiv.className = 'status' + (cls ? ' ' + cls : '');
  }

  function showResults(json) {
    resultArea.classList.remove('hidden');
    const pretty = JSON.stringify(json, null, 2);
    jsonOutput.value = pretty;
  }

  function clearResults() {
    resultArea.classList.add('hidden');
    jsonOutput.value = '';
  }

  function sendScrapeMessage(tabId, limit) {
    return new Promise((resolve, reject) => {
      chrome.tabs.sendMessage(tabId, { action: 'scrape', limit }, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        if (!response) {
          reject(new Error('No response from content script'));
          return;
        }
        resolve(response);
      });
    });
  }

  function queryActiveTab() {
    return new Promise((res, rej) => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (chrome.runtime.lastError) {
          rej(new Error(chrome.runtime.lastError.message));
          return;
        }
        res(tabs && tabs.length ? tabs[0] : null);
      });
    });
  }

  // Ask background to save posts
  function askBackgroundToSave(posts) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({ action: 'saveToFirebase', posts }, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        resolve(response);
      });
    });
  }

  scrapeBtn.addEventListener('click', async () => {
    clearResults();
    const limit = parseInt(limitInput.value, 10);
    if (!limit || limit <= 0) {
      setStatus('Please enter a valid number (≥1).', 'error');
      return;
    }

    setStatus('Sending scrape command to the active tab...', 'busy');
    scrapeBtn.disabled = true;

    try {
      const tab = await queryActiveTab();
      if (!tab) {
        setStatus('No active tab found.', 'error');
        return;
      }

      try {
        const response = await sendScrapeMessage(tab.id, limit);

        if (response.status === 'success') {
          const posts = Array.isArray(response.data) ? response.data : (response.data.posts || []);
          setStatus(`Scraped ${posts.length} posts.`, 'success');
          showResults(posts);

          // Auto-save: ask background to persist
          setStatus('Sending data to background to save...', 'busy');
          try {
            const bgResp = await askBackgroundToSave(posts);
            if (bgResp && bgResp.status === 'ok') {
              setStatus(`Saved batch (ID: ${bgResp.id})`, 'success');
            } else {
              setStatus('Save failed: ' + (bgResp?.message || 'unknown'), 'error');
            }
          } catch (saveErr) {
            console.error('Background save error:', saveErr);
            setStatus('Save failed: ' + (saveErr.message || saveErr), 'error');
          }

        } else {
          setStatus('Scrape failed: ' + (response.message || 'unknown error'), 'error');
          console.error('Scrape response:', response);
        }
      } catch (sendErr) {
        console.error('sendMessage error', sendErr);
        setStatus('Error sending message: ' + (sendErr.message || sendErr), 'error');
      }
    } catch (err) {
      console.error('Unexpected error', err);
      setStatus('Unexpected error: ' + (err.message || err), 'error');
    } finally {
      scrapeBtn.disabled = false;
    }
  });

  // Download JSON
  downloadBtn.addEventListener('click', () => {
    const text = jsonOutput.value;
    if (!text) return;
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const now = new Date().toISOString().replace(/[:.]/g, '-');
    a.download = `linkedin_posts_${now}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  // Copy JSON
  copyBtn.addEventListener('click', () => {
    const text = jsonOutput.value;
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => {
      setStatus('JSON copied to clipboard.', 'success');
      setTimeout(() => setStatus('', ''), 1500);
    }).catch(err => {
      setStatus('Copy failed: ' + (err.message || err), 'error');
    });
  });

  // Manual Save button (sends to background too)
  saveBtn.addEventListener('click', async () => {
    const text = jsonOutput.value;
    if (!text) {
      setStatus('No JSON to save.', 'error');
      return;
    }

    let posts;
    try {
      posts = JSON.parse(text);
    } catch (err) {
      setStatus('Invalid JSON: cannot save.', 'error');
      return;
    }

    try {
      setStatus('Saving to Firebase via background...', 'busy');
      const resp = await askBackgroundToSave(posts);
      if (resp && resp.status === 'ok') {
        setStatus(`Saved batch (ID: ${resp.id})`, 'success');
      } else {
        setStatus('Save failed: ' + (resp?.message || 'unknown'), 'error');
      }
    } catch (err) {
      console.error('Manual save error', err);
      setStatus('Save failed: ' + (err.message || err), 'error');
    }
  });
});
