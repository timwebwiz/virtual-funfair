import * as THREE from 'three';
import { RIDES } from './activities.js';
import { PARK_GLOW_BLUE } from './park-brand.js';
import { heightAt } from './terrain.js';

function drawMotif(ctx, key, x, y, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 5;
  if (key === 'wheel') {
    // A three-toed dinosaur footprint.
    ctx.beginPath(); ctx.ellipse(0, 12, 16, 20, 0, 0, Math.PI * 2); ctx.fill();
    for (const [toeX, toeY] of [[-18, -16], [0, -25], [18, -16]]) {
      ctx.beginPath(); ctx.ellipse(toeX, toeY, 8, 14, toeX / 70, 0, Math.PI * 2); ctx.fill();
    }
  } else if (key === 'carousel') {
    ctx.beginPath(); ctx.moveTo(0, 33); ctx.lineTo(0, -33); ctx.stroke();
    for (const [side, leafY] of [[-1, 10], [1, -6], [-1, -21]]) {
      ctx.beginPath(); ctx.ellipse(side * 13, leafY, 18, 8, side * -0.5, 0, Math.PI * 2); ctx.fill();
    }
  } else if (key === 'bumblebee') {
    ctx.beginPath(); ctx.ellipse(-11, -18, 12, 18, -0.6, 0, Math.PI * 2); ctx.ellipse(11, -18, 12, 18, 0.6, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, 8, 24, 19, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#17233c'; ctx.lineWidth = 6;
    for (const stripe of [-8, 6]) { ctx.beginPath(); ctx.moveTo(stripe, -8); ctx.lineTo(stripe, 24); ctx.stroke(); }
  } else if (key === 'teaParty') {
    ctx.beginPath(); ctx.ellipse(0, 8, 23, 18, 0, 0, Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-23, 8); ctx.lineTo(23, 8); ctx.stroke();
    ctx.beginPath(); ctx.arc(27, 13, 9, -Math.PI / 2, Math.PI / 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-28, 31); ctx.lineTo(28, 31); ctx.stroke();
  } else if (key === 'webSlinger') {
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(angle) * 34, Math.sin(angle) * 34); ctx.stroke();
    }
    for (const radius of [12, 23, 34]) {
      ctx.beginPath();
      for (let i = 0; i <= 8; i++) {
        const angle = i * Math.PI / 4;
        if (i === 0) ctx.moveTo(radius, 0);
        else ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      }
      ctx.stroke();
    }
  } else {
    ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

export function createRideSigns(scene) {
  return Object.entries(RIDES).map(([key, ride]) => {
    const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 384;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#17233c'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = ride.themeColor; ctx.lineWidth = 14; ctx.strokeRect(7, 7, 754, 370);
    drawMotif(ctx, key, 53, 246, ride.themeColor);
    drawMotif(ctx, key, 715, 246, ride.themeColor);
    ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = 'bold 42px system-ui';
    ctx.fillText(ride.label.toUpperCase(), 384, 58, 700);
    ctx.font = '26px system-ui'; ctx.fillText(ride.theme, 384, 99, 700);
    ctx.fillStyle = '#fff1cf'; ctx.fillRect(86, 116, 596, 54);
    ctx.fillStyle = '#17233c'; ctx.font = 'bold 32px system-ui';
    ctx.fillText(`${ride.ticketCost} VIRTUAL TICKET${ride.ticketCost === 1 ? '' : 'S'} PER RIDE`, 384, 153, 570);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 24px system-ui';
    ctx.fillText('Wait for the operator signal', 384, 216, 590);
    ctx.fillText('Two operators check all restraints', 384, 254, 590);
    ctx.fillText('Stay seated until stopped; exit when directed', 384, 292, 590);
    ctx.font = '21px system-ui'; ctx.fillStyle = '#ffe49a';
    ctx.fillText('Virtual ride · Assistance call box nearby', 384, 350, 690);
    const texture = new THREE.CanvasTexture(canvas), sign = new THREE.Group();
    texture.colorSpace = THREE.SRGBColorSpace;
    sign.name = `rideSafetySign:${key}`;
    const postMaterial = new THREE.MeshStandardMaterial({ color: '#555b66', metalness: 0.35 });
    for (const x of [-1.4, 1.4]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.2, 8), postMaterial);
      post.position.set(x, 1.1, 0); post.castShadow = true; sign.add(post);
    }
    const board = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.7, 0.18), new THREE.MeshStandardMaterial({ color: '#17233c', emissive: PARK_GLOW_BLUE, emissiveIntensity: 0.35 }));
    board.position.y = 2.1; board.castShadow = true; sign.add(board);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.5), new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }));
    face.position.set(0, 2.1, 0.1); sign.add(face);
    const x = ride.x + 4.8, z = ride.z + 1.5;
    sign.position.set(x, heightAt(x, z), z); scene.add(sign);
    return sign;
  });
}
