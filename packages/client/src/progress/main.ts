// The XP testing screen as its own page (xp.html).
import '../ui/theme.css';
import { startCosmetics } from '../store/apply.js';
import { openSandbox } from './sandbox.js';

startCosmetics();
openSandbox(document.getElementById('app')!);
