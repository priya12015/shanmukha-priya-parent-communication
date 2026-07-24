const fs = require('fs');
const path = require('path');
const file = path.join('c:/Users/csahi/Downloads/Parent communication/parent-frontend/src/components/FloatingChat.tsx');
let content = fs.readFileSync(file, 'utf8');

// Change button position
content = content.replace(/bottom: '2rem',\n\s*right: '2rem',/g, "bottom: '1rem',\n            right: '1rem',");

// Change button robot size
content = content.replace(/width: '64px',\n\s*height: '64px',/g, "width: '48px',\n              height: '48px',");

// Make SVG robot icon viewBox fit a 48px square better
// Wait, the SVG has a viewBox="0 0 64 80". Let's change its width/height from '100%' to '36px'
content = content.replace(/width="100%" height="100%" viewBox="0 0 64 80"/, 'width="36" height="42" viewBox="0 0 64 80"');

// Reduce speech bubble size
content = content.replace(/fontSize: '0\.65rem',/g, "fontSize: '0.55rem',");
content = content.replace(/padding: '3px 10px',/g, "padding: '2px 6px',");

fs.writeFileSync(file, content);
console.log('Updated FloatingChat.tsx');

const cssFile = path.join('c:/Users/csahi/Downloads/Parent communication/parent-frontend/src/index.css');
let cssContent = fs.readFileSync(cssFile, 'utf8');

cssContent = cssContent.replace(
  /\.floating-chat-window \{\n  position: fixed;\n  bottom: 2rem;\n  right: 2rem;\n  width: 340px;\n  height: 500px;/g,
  ".floating-chat-window {\n  position: fixed;\n  bottom: 1rem;\n  right: 1rem;\n  width: 300px;\n  height: 420px;"
);

fs.writeFileSync(cssFile, cssContent);
console.log('Updated index.css');
