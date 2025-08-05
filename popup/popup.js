// popup/popup.js
document.addEventListener('DOMContentLoaded', () => {
  const limitInput = document.getElementById('limit');
  const scrapeBtn = document.getElementById('scrapeBtn');
  const statusDiv = document.getElementById('status');
  const resultArea = document.getElementById('resultArea');
  const jsonOutput = document.getElementById('jsonOutput');
  const downloadBtn = document.getElementById('downloadBtn');
  const copyBtn = document.getElementById('copyBtn');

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

  scrapeBtn.addEventListener('click', () => {
    clearResults();
    const limit = parseInt(limitInput.value, 10);
    if (!limit || limit <= 0) {
      setStatus('Please enter a valid number (≥1).', 'error');
      return;
    }

    setStatus('Sending scrape command to the active tab...', 'busy');
    scrapeBtn.disabled = true;

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs || tabs.length === 0) {
        setStatus('No active tab found.', 'error');
        scrapeBtn.disabled = false;
        return;
      }

      const tabId = tabs[0].id;

      // Send message to content script
      chrome.tabs.sendMessage(tabId, { action: 'scrape', limit }, (response) => {
        scrapeBtn.disabled = false;

        if (chrome.runtime.lastError) {
          // Content script may not be injected on this page
          setStatus('Error: ' + chrome.runtime.lastError.message, 'error');
          console.error('sendMessage lastError:', chrome.runtime.lastError);
          return;
        }

        if (!response) {
          setStatus('No response from page. Make sure you are on a LinkedIn page and it is loaded.', 'error');
          return;
        }

        if (response.status === 'success') {
          setStatus(`Scraped ${response.data.length} posts.`, 'success');
          showResults(response.data);
        } else {
          setStatus('Scrape failed: ' + (response.message || 'unknown error'), 'error');
          console.error('Scrape response:', response);
        }
      });
    });
  });

  downloadBtn.addEventListener('click', () => {
    const text = jsonOutput.value;
    if (!text) return;
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const now = new Date().toISOString().replace(/[:.]/g,'-');
    a.download = `linkedin_posts_${now}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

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
});
