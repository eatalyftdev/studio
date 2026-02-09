'use server';
/**
 * @fileOverview This node has been deprecated. 
 * Agency onboarding logic has been moved to the client-side writeBatch pattern 
 * to adhere to Security Rule validation requirements.
 */

export async function createAgencyAction() {
    return { success: false, error: "Action deprecated. Initialize nodes via client-side terminal." };
}
