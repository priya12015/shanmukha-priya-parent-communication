import { runAIWorkflow } from '../src/ai/workflows/mainWorkflow';

async function test() {
  const studentId = 'cmr0gi1wy001ur8c1n9g5lmqx';
  const question = 'What is the fee structure?';
  console.log(`Running test chatbot query for student: ${studentId}, question: "${question}"`);
  
  try {
    const res = await runAIWorkflow(question, studentId);
    console.log("=== CHATBOT RESPONSE ===");
    console.log(JSON.stringify(res, null, 2));
  } catch (err) {
    console.error("Test failed:", err);
  }
}

test();
