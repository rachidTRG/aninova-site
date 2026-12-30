const { execSync } = require('child_process');
try {
  const out = execSync('git log --oneline -3', { cwd: 'C:\\Users\\Admin\\Documents\\Default Project\\anime-site' }).toString();
  console.log(out);
} catch(e) {
  console.log('git error:', e.message);
}
