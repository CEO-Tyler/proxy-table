// The XP testing screen as its own page (xp.html).
import '../ui/theme.css';
import '../ui/styles.css';
import '../audio/clicks.js';
import { startCosmetics } from '../store/apply.js';
import { openSandbox } from './sandbox.js';

startCosmetics();
openSandbox(document.getElementById('app')!);
