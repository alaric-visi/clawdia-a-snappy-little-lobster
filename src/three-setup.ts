import { ColorManagement } from 'three';

// Clawdia's colours and lighting were tuned on three.js r128, which treated
// every colour as-is and did no colour-space conversion. Turning colour
// management off (together with linear output in app.ts) keeps that look.
// This module must be imported before anything creates a THREE.Color.
ColorManagement.enabled = false;
