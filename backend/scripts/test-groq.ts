import { ChatOpenAI } from '@langchain/openai';
import dotenv from 'dotenv';
dotenv.config();

async function test() {
  console.log("GROQ API KEY:", process.env.GROQ_API_KEY);
  const llm = new ChatOpenAI({
    model: 'llama-3.3-70b-versatile',
    temperature: 0.1,
    apiKey: process.env.GROQ_API_KEY,
    configuration: {
      baseURL: 'https://api.groq.com/openai/v1',
    },
  });

  try {
    console.log("Calling GROQ...");
    const res = await llm.invoke("Hello, say 'hello back'!");
    console.log("Response:", res.content);
  } catch (err: any) {
    console.error("GROQ call failed:", err.message || err);
  }
}

test();
