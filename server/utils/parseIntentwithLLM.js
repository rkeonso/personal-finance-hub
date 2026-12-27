// server/utils/parseIntentWithLLM.js
import { GoogleGenAI, Type } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const geminiCommandSchema = {
  type: Type.OBJECT,
  properties: {
    intent: {
      type: Type.STRING,
      enum: ['FILTER_TRANSACTIONS', 'CATEGORY_SUMMARY', 'UNSUPPORTED'],
    },
    category: { type: Type.STRING, nullable: true },
    minAmount: { type: Type.NUMBER, nullable: true },
    maxAmount: { type: Type.NUMBER, nullable: true },
    startDate: { type: Type.STRING, nullable: true },
    endDate: { type: Type.STRING, nullable: true },
    explanation: { type: Type.STRING },
  },
  required: [
    'intent',
    'category',
    'minAmount',
    'maxAmount',
    'startDate',
    'endDate',
    'explanation',
  ],
};

export async function parseIntentWithLLM(prompt, todayIso) {
  const systemPrompt = [
    `You are a read-only financial query parser. Today is ${todayIso}.`,
    `Map the user's natural-language question into the JSON schema.`,
    `If the user asks to delete, edit, add, transfer, or do anything outside filtering/summarizing transactions, set intent to "UNSUPPORTED".`,
    `Never invent categories or SQL. Resolve relative dates (like "last month") relative to ${todayIso} in YYYY-MM-DD format.`,
  ].join(' ');

  const response = await ai.models.generateContent({
    model: 'gemini-3.5-flash-lite',
    contents: prompt,
    config: {
      systemInstruction: systemPrompt,
      temperature: 0,
      responseMimeType: 'application/json',
      responseSchema: geminiCommandSchema,
    },
  });

  return JSON.parse(response.text);
}