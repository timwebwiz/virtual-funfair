import * as THREE from 'three';
import { buildAvatar } from './avatar.js';
import { SHOP_ITEMS, priceLabel } from './shop-catalog.js';
import { buildItemModel, getShopModels } from './shop-models.js';
import { MIDWAY_SHOPS, MIDWAY_FOOD_STALLS } from './midway-layout.js';

// Sample goods and price cards at each vendor.
export function createVendorDisplays(scene) {
  const displays = new THREE.Group();
  displays.name = 'vendorDisplays';
  const card = (text, x, y, z, facing) => {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 128;
    const context = canvas.getContext('2d');
    context.fillStyle = '#17171b'; context.fillRect(0, 0, 512, 128);
    context.fillStyle = '#ffd75e'; context.font = 'bold 44px sans-serif';
    context.textAlign = 'center'; context.textBaseline = 'middle';
    context.fillText(text, 256, 64, 490);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.3), new THREE.MeshBasicMaterial({ map }));
    mesh.name = 'vendorPriceCard';
    mesh.position.set(x, y, z);
    mesh.rotation.y = facing * Math.PI / 2;
    displays.add(mesh);
  };
  for (const item of SHOP_ITEMS.filter(entry => entry.consume)) {
    const stall = MIDWAY_FOOD_STALLS.find(entry => entry.name === item.vendor);
    card(`${item.label}: ${priceLabel(item.price)}`, stall.x + stall.inward * 0.43, 0.55, stall.z, stall.inward);
    for (const offset of [0.15, 0.65, 1.15]) {
      const model = buildItemModel(item.model);
      if (!model) continue;
      model.position.set(stall.x + stall.inward * 0.2, 1, stall.z + offset);
      model.scale.setScalar(1.25);
      displays.add(model);
    }
  }
  const souvenirs = MIDWAY_SHOPS.find(shop => shop.name === 'Park Souvenirs');
  card('Shirts: 5 tokens · Posters: 2 tokens', souvenirs.x - 1.76, 0.55, souvenirs.z + 0.6, -1);
  scene.add(displays);
  return displays;
}

// Armband shop: priced vendor items, a 3D virtual fitting room and owned souvenirs.
export function initShop({ getAvatar, wear, consume, buy, modelDetails }) {
  const $ = id => document.getElementById(id);
  let signedIn = false, owned = {}, preview = null;
  const status = text => { $('shopStatus').textContent = text; };

  function show(model, height, distance) {
    if (!preview) {
      const renderer = new THREE.WebGLRenderer({ canvas: $('shopPreview'), antialias: true, preserveDrawingBuffer: true });
      renderer.setSize(240, 300, false);
      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#e9eef5');
      scene.add(new THREE.HemisphereLight('#ffffff', '#54606e', 2.2));
      const sun = new THREE.DirectionalLight('#ffffff', 1.6);
      sun.position.set(2, 3, 4); scene.add(sun);
      preview = { renderer, scene, camera: new THREE.PerspectiveCamera(35, 0.8, 0.05, 30), model: null };
    }
    if (preview.model) preview.scene.remove(preview.model);
    preview.model = model;
    model.rotation.y = 0.35;
    preview.scene.add(model);
    preview.camera.position.set(0, height + distance * 0.12, distance);
    preview.camera.lookAt(0, height, 0);
    $('shopPreview').hidden = false;
    // Print textures load asynchronously, so draw again once they arrive.
    const draw = () => preview.renderer.render(preview.scene, preview.camera);
    draw(); setTimeout(draw, 300); setTimeout(draw, 1500);
  }

  function tryOn(item) {
    const avatar = getAvatar();
    const models = getShopModels();
    if (!avatar || !models) { status('The fitting room is still loading.'); return; }
    const model = buildAvatar({ ...avatar, souvenirShirt: item.design }, null, modelDetails?.());
    const scale = model.userData.top / 2;
    show(model, 1.05 * scale, 3.5 * scale);
    const fit = models.fitShirt(avatar);
    status(`${item.label} fitted to your avatar: size ${fit.size}, ${Math.round(fit.chest * 100)} cm wide, ${Math.round(fit.length * 100)} cm long (virtual).`);
  }

  function view(item) {
    const model = buildItemModel(item.model);
    if (!model) { status('The vendor display is still loading.'); return; }
    show(model, 0.22, 1.1);
    status(`${item.label}: ${priceLabel(item.price)} from ${item.vendor}.`);
  }

  const button = (label, onclick, disabled = false) => {
    const element = document.createElement('button');
    element.type = 'button'; element.textContent = label; element.disabled = disabled; element.onclick = onclick;
    return element;
  };

  function render() {
    const wearing = getAvatar()?.souvenirShirt || '';
    $('shopItems').replaceChildren(...SHOP_ITEMS.map(item => {
      const row = document.createElement('li');
      const count = owned[item.id] || 0;
      const label = document.createElement('span');
      label.textContent = `${item.vendor}: ${item.label}, ${priceLabel(item.price)}${count ? ` (owned: ${count})` : ''} `;
      row.append(label, item.design ? button('Try on', () => tryOn(item)) : button('View', () => view(item)));
      if (item.keep === 'once' && count) {
        const on = wearing === item.design;
        row.append(button(on ? 'Take off' : 'Wear', () => {
          wear(on ? '' : item.design);
          status(on ? `${item.label} taken off.` : `You are wearing the ${item.label.toLowerCase()}.`);
          render();
        }));
      } else {
        const buyButton = button(`Buy for ${priceLabel(item.price)}`, async () => {
          buyButton.disabled = true;
          try {
            if (!await buy(item.id)) return;
            if (item.design) { wear(item.design); tryOn(item); status(`Bought and fitted: you are wearing the ${item.label.toLowerCase()}.`); }
            else {
              view(item);
              const used = item.consume && consume(item.consume);
              status(`Bought ${item.label.toLowerCase()} for ${priceLabel(item.price)}.${used ? ' Enjoy!' : ''}`);
            }
          } catch (error) { status(error.message); }
          finally { render(); }
        }, !signedIn);
        row.append(buyButton);
      }
      return row;
    }));
    if (!signedIn) $('shopSignIn').textContent = 'Sign in to buy. You can view items and try on shirts as a guest.';
    else $('shopSignIn').textContent = 'Purchases use the virtual tokens on your armband.';
  }

  render();
  return {
    render,
    view,
    // null means signed out; otherwise a map of owned item ids to quantities.
    setOwned(next) {
      signedIn = !!next; owned = next || {};
      const design = getAvatar()?.souvenirShirt;
      if (design && !owned[SHOP_ITEMS.find(item => item.design === design)?.id]) wear('');
      render();
    }
  };
}
