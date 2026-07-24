const fs = require('fs');
const path = require('path');
const file = path.join('c:/Users/csahi/Downloads/Parent communication/parent-frontend/src/portals/ManagementPortal.tsx');
let content = fs.readFileSync(file, 'utf8');

// 1. Add polling to adminComplaints
content = content.replace(
/    queryKey: \['adminComplaints'\],\n\s*queryFn: async \(\) => \{\n\s*const res = await api\.get\('\/api\/admin\/complaints'\);\n\s*return res\.data\.data \|\| \[\];\n\s*\}\n\s*\}\);/,
    queryKey: ['adminComplaints'],
    queryFn: async () => {
      const res = await api.get('/api/admin/complaints');
      return res.data.data || [];
    },
    refetchInterval: 3000
  });
);

// 2. Disable Resolve Ticket button
content = content.replace(
/onClick=\{\(\) => handleUpdateComplaintStatus\(selectedComplaint\.id, 'RESOLVED'\)\}/,
onClick={() => handleUpdateComplaintStatus(selectedComplaint.id, 'RESOLVED')} disabled={adminUpdateStatusMutation.isPending}
);

// 3. Disable Close Ticket button
content = content.replace(
/onClick=\{\(\) => handleUpdateComplaintStatus\(selectedComplaint\.id, 'CLOSED'\)\}/,
onClick={() => handleUpdateComplaintStatus(selectedComplaint.id, 'CLOSED')} disabled={adminUpdateStatusMutation.isPending}
);

// 4. Disable Reopen Ticket button
content = content.replace(
/onClick=\{\(\) => handleUpdateComplaintStatus\(selectedComplaint\.id, 'OPEN'\)\}/,
onClick={() => handleUpdateComplaintStatus(selectedComplaint.id, 'OPEN')} disabled={adminUpdateStatusMutation.isPending}
);

// 5. Disable Reply form send button
content = content.replace(
/<button type="submit" className="btn btn-primary" style=\{\{ padding: '0\.5rem 1\.25rem', display: 'flex', alignItems: 'center', gap: '0\.5rem' \}\}>\n\s*<span>Send<\/span>\n\s*<\/button>/,
<button type="submit" className="btn btn-primary" style={{ padding: '0.5rem 1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }} disabled={adminReplyMutation.isPending}>
                      <span>{adminReplyMutation.isPending ? 'Sending...' : 'Send'}</span>
                    </button>
);

fs.writeFileSync(file, content);
console.log('Fixed ManagementPortal');
