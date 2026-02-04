'use server';
/**
 * @fileOverview A simple flow to generate a welcome quote.
 *
 * - generateWelcomeQuote - A function that generates a personalized quote.
 * - WelcomeQuoteInput - The input type for the generateWelcomeQuote function.
 * - WelcomeQuoteOutput - The return type for the generateWelcomeQuote function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const WelcomeQuoteInputSchema = z.object({
  name: z.string().describe('The name of the user to welcome.'),
});
export type WelcomeQuoteInput = z.infer<typeof WelcomeQuoteInputSchema>;

const WelcomeQuoteOutputSchema = z.object({
  quote: z
    .string()
    .describe('A short, motivational, and friendly welcome message.'),
});
export type WelcomeQuoteOutput = z.infer<typeof WelcomeQuoteOutputSchema>;

export async function generateWelcomeQuote(
  input: WelcomeQuoteInput
): Promise<WelcomeQuoteOutput> {
  return welcomeQuoteFlow(input);
}

const prompt = ai.definePrompt({
  name: 'welcomeQuotePrompt',
  input: {schema: WelcomeQuoteInputSchema},
  output: {schema: WelcomeQuoteOutputSchema},
  prompt: `Generate a short, friendly, and motivational welcome quote for a user named {{{name}}}. Keep it under 15 words.`,
});

const welcomeQuoteFlow = ai.defineFlow(
  {
    name: 'welcomeQuoteFlow',
    inputSchema: WelcomeQuoteInputSchema,
    outputSchema: WelcomeQuoteOutputSchema,
  },
  async input => {
    try {
      const {output} = await prompt(input);
      if (output?.quote) return output;
      throw new Error('Empty AI output');
    } catch (error) {
      console.error('Welcome quote AI generation failed, using fallback:', error);
      // Fallback quote if AI is exhausted or fails
      return {
        quote: `Every journey begins with a single tap. Welcome to the horizon, ${input.name.split(' ')[0]}.`
      };
    }
  }
);
