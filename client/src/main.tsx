import React from 'react';
import { createRoot } from 'react-dom/client';
import { Lobby } from './lobby/Lobby.js';
import './style.css';

createRoot(document.getElementById('root')!).render(<Lobby />);
