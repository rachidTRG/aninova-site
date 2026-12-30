const fs = require('node:fs');
const sqlitePath = 'C:\\Users\\Admin\\AppData\\Local\\Temp\\opencode\\sqlite-tools\\sqlite3.exe';
const gitPath = 'C:\\Users\\Admin\\AppData\\Local\\Temp\\opencode\\portable-git\\cmd\\git.exe';
console.log('sqlite exists:', fs.existsSync(sqlitePath));
console.log('git exists:', fs.existsSync(gitPath));
