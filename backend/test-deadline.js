import fetch from 'node-fetch';

async function run() {
  const res = await fetch('http://localhost:4000/api/admin/fees/deadlines', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      className: 'Class 10',
      feeComponent: 'Transportation Fee',
      deadlineDate: '2026-08-01'
    })
  });
  console.log(res.status, await res.text());
}

run();
