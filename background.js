// background.js (MV3 service worker - module)
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-app.js";
import { getFirestore, collection, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/9.15.0/firebase-firestore.js";

// Adjust this path if firebase-config.js is in another folder. We import it
// as a module from the extension; using a relative path works if file is at scripts/firebase-config.js.
import { firebaseConfig } from "./scripts/firebase-config.js";

let db = null;
let firebaseReady = false;

async function initFirebase() {
  try {
    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    firebaseReady = true;
    console.log('[background] Firebase initialized');
  } catch (err) {
    firebaseReady = false;
    console.error('[background] Firebase init error:', err);
  }
}

// Call immediately on service worker startup
initFirebase();

/**
 * Save batch of posts to Firestore
 * @param {Array} posts
 * @returns {Promise<string>} document id
 */
async function saveBatch(posts) {
  if (!firebaseReady) throw new Error('Firebase not initialized');
  if (!Array.isArray(posts)) throw new Error('posts must be an array');

  const docRef = await addDoc(
    collection(db, 'linkedin_posts_batches'),
    {
      createdAt: serverTimestamp(),
      totalPosts: posts.length,
      posts
    }
  );
  return docRef.id;
}

// Message listener: handles save requests from popup or content/background
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  // Save request
  if (msg && msg.action === 'saveToFirebase') {
    const posts = msg.posts || [];
    console.log('[background] saveToFirebase request, posts length:', posts.length);

    // perform async save and reply
    saveBatch(posts).then(docId => {
      sendResponse({ status: 'ok', id: docId });
    }).catch(err => {
      console.error('[background] save error:', err);
      sendResponse({ status: 'error', message: err.message || String(err) });
    });

    // Keep the message channel open for async response
    return true;
  }

  // You can add other actions here (e.g., background-only tasks)
});
