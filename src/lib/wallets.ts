
'use server';

import { doc, getDoc, setDoc, serverTimestamp, type Firestore } from "firebase/firestore";

/**
 * Checks if a wallet exists for the given user ID and creates one if it doesn't.
 * This function is designed to be called safely after any user signup or login.
 * The Firestore security rules prevent creating a wallet if one already exists.
 *
 * @param firestore The Firestore instance.
 * @param userId The UID of the user, driver, agent, or vendor.
 * @param role A string indicating the user's role (e.g., 'user', 'driver').
 */
export async function ensureWallet(firestore: Firestore, userId: string, role: string) {
    if (!firestore || !userId) {
        console.error("Firestore instance or User ID is missing. Cannot ensure wallet.");
        return;
    }

    const walletRef = doc(firestore, 'wallets', userId);

    try {
        const walletSnap = await getDoc(walletRef);
        
        if (!walletSnap.exists()) {
            // Wallet does not exist, so let's create it.
            // The security rule will ensure this only happens once.
            const walletData = {
                ownerId: userId,
                balance: 0,
                currency: "XAF",
                role: role,
                createdAt: serverTimestamp(),
            };
            await setDoc(walletRef, walletData);
            console.log(`Wallet created for ${role} with ID: ${userId}`);
        }
    } catch (error) {
        // This might catch permission errors if the rule is misconfigured,
        // but the rules are designed to allow this specific create operation.
        // We log it for debugging but don't need to throw, as the app can continue.
        console.error("Error ensuring wallet exists:", error);
    }
}
