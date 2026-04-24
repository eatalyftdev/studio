import { getAuth } from 'firebase/auth';
import { getApps, initializeApp } from 'firebase/app';
import { firebaseConfig } from '@/firebase/config';

// Ensure Firebase is initialized before calling getAuth
function getSafeAuth() {
  const apps = getApps();
  const app = apps.length > 0 ? apps[0] : initializeApp(firebaseConfig);
  return getAuth(app);
}

export async function apiClient(url: string, options: any = {}) {
  try {
    const auth = getSafeAuth();
    
    // Wait for the auth state to settle before attempting to get the current user.
    await auth.authStateReady();
    const user = auth.currentUser;

    let token = null;
    if (user) {
      token = await user.getIdToken();
    }

    const headers = {
      "Content-Type": "application/json",
      ...(options.headers || {}),
      // Prefer explicitly passed authorization over automatically derived one
      ...(token && !options.headers?.Authorization && !options.headers?.authorization && !options.headers?.authorization?.toLowerCase() 
        ? { Authorization: `Bearer ${token}` } 
        : {})
    };

    if (process.env.NODE_ENV !== 'production') {
      console.log("API REQUEST:", { url, hasToken: !!headers.Authorization });
    }

    let response = await fetch(url, {
      ...options,
      headers,
      credentials: "include"
    });

    // Optional: Retry logic on 401
    if (response.status === 401 && user) {
      console.warn("401 Unauthorized:", url, "- Attempting token refresh");
      const newToken = await user.getIdToken(true); // force refresh

      const retryHeaders = {
        ...headers,
        Authorization: `Bearer ${newToken}`
      };

      response = await fetch(url, {
        ...options,
        headers: retryHeaders,
        credentials: "include" // Ensure credentials are an option here too depending on exact needs
      });
      
      if (response.status === 401) {
        console.error("401 Unauthorized permanently after token refresh:", url);
      }
    }

    return response;
  } catch (error) {
    console.error("API Client Error:", error);
    throw error;
  }
}
