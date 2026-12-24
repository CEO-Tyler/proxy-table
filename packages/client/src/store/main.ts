// The store on a page of its own (store.html), for showing it without a server.
import '../ui/theme.css';
import { startCosmetics } from './apply.js';
import { openStore } from './store.js';

startCosmetics();
openStore(document.getElementById('app')!);
