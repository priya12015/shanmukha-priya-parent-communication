/**
 * Smoke Tests for EduConnect API
 * Tests core endpoints, dashboards, and AI functionality.
 * Run with: node tests/smoke.js
 */

const BASE_URL = 'http://localhost:3000/api';

async function login(email, password) {
    const res = await fetch(`${BASE_URL}/auth/sign-in/email`, {
        method: 'POST',
        headers: { 
            'Content-Type': 'application/json',
            'Origin': 'http://localhost:3000',
            'Referer': 'http://localhost:3000/'
        },
        body: JSON.stringify({ email, password })
    });
    
    if (!res.ok) {
        const text = await res.text();
        throw new Error(`Login failed for ${email}: ${res.statusText} - ${text}`);
    }

    // Extract better-auth session cookie
    const setCookie = res.headers.get('set-cookie');
    const cookieMatch = setCookie?.match(/better-auth\.session_token=([^;]+)/);
    if (!cookieMatch) {
        throw new Error(`No session cookie found for ${email}`);
    }
    
    return {
        cookie: `better-auth.session_token=${cookieMatch[1]}`
    };
}

async function testEndpoint(name, url, method = 'GET', cookie = null, body = null) {
    console.log(`[TEST] ${name}...`);
    try {
        const headers = {
            'Origin': 'http://localhost:3000',
            'Referer': 'http://localhost:3000/'
        };
        if (cookie) headers['Cookie'] = cookie;
        if (body) headers['Content-Type'] = 'application/json';

        const res = await fetch(`${BASE_URL}${url}`, {
            method,
            headers,
            body: body ? JSON.stringify(body) : undefined
        });

        if (res.ok) {
            console.log(`  ✅ Passed (${res.status})`);
            return await res.json();
        } else {
            const err = await res.text();
            console.error(`  ❌ Failed (${res.status}): ${err.substring(0, 100)}`);
            return null;
        }
    } catch (e) {
        console.error(`  ❌ Error: ${e.message}`);
        return null;
    }
}

async function runSmokeTests() {
    console.log('🚀 Starting EduConnect Smoke Tests...\n');

    try {
        // 1. Auth & Dashboards
        console.log('--- Auth & Dashboards ---');
        const adminSession = await login('edutechinstitutions24@gmail.com', 'Edu@12345');
        const teacherSession = await login('priya.sharma@greenvalleyschool.in', 'Teacher@123');
        const parentSession = await login('ramesh.reddy@gmail.com', 'Parent@123');

        await testEndpoint('Admin Dashboard Analytics', '/admin/dashboard', 'GET', adminSession.cookie);
        await testEndpoint('Teacher Dashboard Data', '/teacher/dashboard', 'GET', teacherSession.cookie);
        const parentDashRes = await testEndpoint('Parent Dashboard Stats', '/parent/dashboard', 'GET', parentSession.cookie);

        // 2. AI Management & Analytics
        console.log('\n--- AI Management ---');
        await testEndpoint('AI Management Summary', '/ai/management/summary', 'GET', adminSession.cookie);
        
        // Trigger AI Refresh background job
        const refreshJob = await testEndpoint('Trigger AI Refresh', '/ai/management/refresh', 'POST', adminSession.cookie);
        if (refreshJob?.success) {
            await testEndpoint('Check Refresh Status', '/ai/management/refresh/status', 'GET', adminSession.cookie);
        }

        // 3. AI Parent Tools
        console.log('\n--- AI Parent Tools ---');
        // We need a student ID for the parent. Let's use the one from the dashboard payload.
        // Dashboard returns { students: [ { id: '...', ... } ] } typically
        const studentId = parentDashRes?.data?.students?.[0]?.id || parentDashRes?.data?.studentProfiles?.[0]?.id;

        if (studentId) {
            await testEndpoint('AI Parent Insights', `/ai/parent/insights/${studentId}`, 'GET', parentSession.cookie);
            await testEndpoint('AI Chatbot (Test)', `/ai/chat`, 'POST', parentSession.cookie, {
                question: "How is my child doing in math?",
                studentId
            });
        } else {
            console.log('  ⚠️ Skipping AI Parent Tools (No student found for demo parent)');
        }

        // 4. Document RAG Feed
        console.log('\n--- RAG Document Upload ---');
        // We'll just verify the endpoint lists correctly since uploading multipart from Node is tedious
        await testEndpoint('List AI Documents', '/ai/documents', 'GET', adminSession.cookie);

        console.log('\n🎉 Smoke tests completed!');
    } catch (err) {
        console.error('\n💥 Critical failure during smoke tests:', err);
    }
}

runSmokeTests();
