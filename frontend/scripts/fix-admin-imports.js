import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const adminDir = path.resolve(__dirname, '../src/admin');

const files = fs.readdirSync(adminDir).filter(f => f.endsWith('.jsx'));

files.forEach(f => {
  const full = path.join(adminDir, f);
  let content = fs.readFileSync(full, 'utf8');

  // Fix sidebar and admin modals to point to ./components/
  content = content.replace(/from\s+['"]\.\.\/components\/Sidebar['"]/g, "from './components/AdminSidebar'");
  content = content.replace(/from\s+['"]\.\.\/components\/UniversalImportModal['"]/g, "from './components/UniversalImportModal'");
  content = content.replace(/from\s+['"]\.\.\/components\/CulturalImportModal['"]/g, "from './components/CulturalImportModal'");
  content = content.replace(/from\s+['"]\.\.\/components\/TechnicalImportModal['"]/g, "from './components/TechnicalImportModal'");
  content = content.replace(/from\s+['"]\.\.\/components\/EventDetailsModal['"]/g, "from './components/EventDetailsModal'");
  content = content.replace(/from\s+['"]\.\.\/components\/WaitingListModal['"]/g, "from './components/WaitingListModal'");

  // Fix double ../ back to single ../ for src/ level modules
  content = content.replace(/from\s+['"]\.\.\/\.\.\/components\//g, "from '../components/");
  content = content.replace(/from\s+['"]\.\.\/\.\.\/utils\//g, "from '../utils/");
  content = content.replace(/from\s+['"]\.\.\/\.\.\/context\//g, "from '../context/");

  fs.writeFileSync(full, content, 'utf8');
  console.log('Fixed imports in', f);
});
