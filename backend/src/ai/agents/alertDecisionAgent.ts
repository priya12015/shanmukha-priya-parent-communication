import { ChatOpenAI } from '@langchain/openai';
import { invokeLLMWithLogging, cleanAndParseJSON } from '../services/llmService';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';
import { z } from 'zod';

const llm = new ChatOpenAI({
  model: 'llama-3.3-70b-versatile',
  temperature: 0.1,
  apiKey: process.env.GROQ_API_KEY,
  configuration: {
    baseURL: 'https://api.groq.com/openai/v1',
  },
});

export const AlertDecisionSchema = z.object({
  alerts: z.array(z.object({
    type: z.enum(["ATTENDANCE", "ACADEMIC", "FEE", "BEHAVIOUR", "ASSIGNMENT", "ACHIEVEMENT"]),
    severity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
    title: z.string().max(60),
    portalMessage: z.string().max(300),
    sendSms: z.boolean(),
    smsMessage: z.string().max(160).nullable(),
    sendEmail: z.boolean(),
    emailSubject: z.string().nullable(),
    reasoning: z.string().describe("One sentence explaining why this alert was triggered").optional()
  }))
});

export type AlertDecision = z.infer<typeof AlertDecisionSchema>['alerts'];

export async function callAlertDecisionAgent(
  studentData: any,
  analytics: any,
  activeAlerts: any[],
  upcomingDeadlines: any[] = []
): Promise<Array<{
  type: string;
  title: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  portalMessage: string;
  sendSms: boolean;
  smsMessage: string | null;
  sendEmail: boolean;
  emailSubject: string | null;
}>> {
  const prompt = `
  You are the central EduConnect Alert Decision Agent.
  Your job is to look at the student's current profile, analytics, active active alerts, and upcoming deadlines, and decide IF we need to fire any new alerts to the parent.
  
  Decision Rules & Guidelines:
  1. Determine alert type based on the issue:
     - FEE: Outstanding fee components or approaching deadlines.
     - ATTENDANCE: Drops in attendance rate or consecutive absences.
     - ACADEMIC: Low marks or poor academic trends.
     - BEHAVIOUR: Critical teacher remarks.
  
  2. Determine severity based on urgency/proximity of the issue:
     - LOW: Minor issue or deadline is far away (e.g. fee deadline > 7 days away).
     - MEDIUM: Moderate issue or deadline is approaching (e.g. fee deadline between 4 and 7 days away).
     - HIGH: Serious issue or deadline is very close (e.g. fee deadline in 1-3 days, attendance drops below 75%, consecutive absences >= 3 days).
     - CRITICAL: Immediate action required (e.g. fee deadline is TODAY or OVERDUE, consecutive absences >= 5 days).
  
  3. Determine Delivery Channels:
     - For LOW severity:
       * sendEmail = false, sendSms = false, smsMessage = null, emailSubject = null. (Portal-only notification)
     - For MEDIUM severity:
       * sendEmail = true, sendSms = false, smsMessage = null, emailSubject = "Upcoming Fee Reminder: [Component Name]" or similar.
     - For HIGH severity:
       * sendEmail = true, sendSms = true, emailSubject = "Urgent: Fee Deadline Approaching", smsMessage = "Short SMS notice (max 160 chars)"
     - For CRITICAL severity:
       * sendEmail = true, sendSms = true, emailSubject = "CRITICAL ALERT: Dues Overdue / Immediate Action Required", smsMessage = "Urgent SMS notice requiring immediate payment (max 160 chars)"

  4. Duplicate Prevention:
     - Look at the "Active Alerts" list below. If an alert of the same type and similar context/title has already been sent recently, DO NOT send a duplicate alert unless the severity has increased.

  CRITICAL MESSAGE WRITING RULES:
  1. Names: Every portalMessage and smsMessage must explicitly mention the student's name (e.g., "Sahithi Challagundla") and parent's name (e.g., "Jyothi") to make it personalized and clear.
  2. Specific Fee Details: Do NOT send generic alerts like "Fee payment overdue. Pay 132200 immediately". You must list the specific outstanding fee components, their pending amounts, and their due dates.
     - Example Portal Message: "Dear Jyothi, this is a reminder that the Admission Fee (₹18,000) and Registration Fee (₹500) for Sahithi Challagundla are due on July 3, 2026. Please clear these outstanding dues to avoid disruption."
     - Example SMS Message: "EduConnect: Admission Fee (₹18,000) & Registration Fee (₹500) for Sahithi Challagundla are due on July 3, 2026. Please pay immediately."
     - Example Email Subject: "Fee Reminder: Admission Fee & Registration Fee for Sahithi Challagundla"
  3. Character Limits:
     - smsMessage: MUST be under 160 characters. Compress and abbreviate if necessary, but keep student name, component names, and due date.
     - title/emailSubject: MUST be under 60 characters.

  Current Date: ${new Date().toISOString()}
  
  Student:
  ${JSON.stringify(studentData.profile, null, 2)}
  
  Analytics:
  ${JSON.stringify(analytics, null, 2)}
  
  Active Alerts (do NOT send duplicates of these):
  ${JSON.stringify(activeAlerts, null, 2)}

  Upcoming Deadlines (Fees, Exams, Events):
  ${JSON.stringify(upcomingDeadlines, null, 2)}
  
  Return a JSON array of alerts to fire. If no alerts are needed, return [].
  Output format:
  [
    {
      "type": "ATTENDANCE" | "ACADEMIC" | "FEE" | "BEHAVIOUR",
      "title": "Alert Title",
      "severity": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
      "portalMessage": "Detailed message for the web portal",
      "sendSms": boolean,
      "smsMessage": "Short SMS message (max 160 chars) or null",
      "sendEmail": boolean,
      "emailSubject": "Email Subject or null"
    }
  ]
  `;

  try {
    const responseText = await invokeLLMWithLogging(prompt, 'callAlertDecisionAgent', { temperature: 0.1 });
    return cleanAndParseJSON(responseText);
  } catch (error) {
    console.error('[AlertDecisionAgent] Error parsing LLM response:', error);
    return [];
  }
}
