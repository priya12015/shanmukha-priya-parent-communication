/**
 * AI Module — Central exports
 * Entry point for all AI functionality.
 * Call runAIWorkflow() from the chat route once Phase 2 wires the frontend.
 */

export { runAIWorkflow } from './workflows/mainWorkflow';
export * from './tools/studentTool';
export * from './services/analytics';
export { searchDocuments } from './rag/ragSearch';
