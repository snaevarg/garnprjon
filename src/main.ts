import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';
import { AppState } from './lib/state/app.svelte';
import { LocalStorageAdapter } from './lib/storage/local';

const app = new AppState(new LocalStorageAdapter());
await app.init();
mount(App, { target: document.getElementById('app')!, props: { app } });
