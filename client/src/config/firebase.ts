import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyBFqpOgMQp6qntBvB7cJ2UQpDZhVLkCJKI",
  authDomain: "first-llm-e9a5a.firebaseapp.com",
  projectId: "first-llm-e9a5a",
  storageBucket: "first-llm-e9a5a.firebasestorage.app",
  messagingSenderId: "847546389902",
  appId: "1:847546389902:web:c0cbd82b65641bcfabc0df",
  measurementId: "G-XCCYHRBB2B"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export default app; 