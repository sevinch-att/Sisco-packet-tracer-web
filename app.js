let devices = [];
let links = [];
let currentTool = 'select';
let selectedCableType = null;
let pendingLinkDevice = null;
let pendingPduSource = null;
let activeDeviceId = null;
let scale = 1;
let cliMode = 'user'; // user, priv, config, if, router-rip
let cliActiveIface = null;

function setBanner(msg) {
  const b = document.getElementById('status-banner');
  if (b) b.innerText = msg;
}

function setTool(tool) {
  currentTool = tool;
  selectedCableType = null;
  pendingLinkDevice = null;
  pendingPduSource = null;
  document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.palette-items button').forEach(b => b.classList.remove('selected-cable'));
  const btn = document.getElementById('tool-' + tool);
  if (btn) btn.classList.add('active');

  if (tool === 'select') setBanner('Rejim: Tanlash / Surish. Qurilmani suring, IP/Port sozlash uchun bosing yoki kabelni tekshiring.');
  if (tool === 'pdu') setBanner('Rejim: Ping (PDU). Manba qurilmani bosing, keyin manzil qurilmani bosing.');
  if (tool === 'delete') setBanner("Rejim: O'chirish. O'chirmoqchi bo'lgan qurilma yoki kabel chizig'ini bosing.");
  render();
}

function selectCable(type) {
  currentTool = 'cable';
  selectedCableType = type;
  pendingLinkDevice = null;
  document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.palette-items button').forEach(b => b.classList.remove('selected-cable'));
  document.getElementById('cable-' + type).classList.add('selected-cable');
  setBanner(`Kabel tanlandi (${type}): 1-qurilmani bosing, keyin 2-qurilmani bosing.`);
  render();
}

function zoomCanvas(delta) {
  scale = Math.min(1.6, Math.max(0.5, scale + delta));
  document.getElementById('canvas-area').style.transform = `scale(${scale})`;
}

function getDeviceSvg(type) {
  if (type === 'router') {
    return `
      <svg viewBox="0 0 64 48">
        <ellipse cx="32" cy="34" rx="26" ry="10" fill="#1565c0" stroke="#0d47a1" stroke-width="2"/>
        <rect x="6" y="16" width="52" height="18" fill="#1976d2"/>
        <line x1="6" y1="16" x2="6" y2="34" stroke="#0d47a1" stroke-width="2"/>
        <line x1="58" y1="16" x2="58" y2="34" stroke="#0d47a1" stroke-width="2"/>
        <ellipse cx="32" cy="16" rx="26" ry="10" fill="#42a5f5" stroke="#0d47a1" stroke-width="2"/>
        <path d="M20 16 L44 16 M32 10 L32 22" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
      </svg>
    `;
  }
  if (type === 'switch') {
    return `
      <svg viewBox="0 0 64 40">
        <rect x="4" y="10" width="56" height="20" rx="3" fill="#00796b" stroke="#004d40" stroke-width="2"/>
        <path d="M14 17 L28 17 M24 14 L28 17 L24 20 M50 23 L36 23 M40 20 L36 23 L40 26" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round"/>
      </svg>
    `;
  }
  if (type === 'laptop') {
    return `
      <svg viewBox="0 0 64 48">
        <rect x="14" y="8" width="36" height="22" rx="2" fill="#546e7a" stroke="#263238" stroke-width="2"/>
        <rect x="17" y="11" width="30" height="16" fill="#b0bec5"/>
        <polygon points="8,32 56,32 60,38 4,38" fill="#78909c" stroke="#263238" stroke-width="2"/>
      </svg>
    `;
  }
  if (type === 'server') {
    return `
      <svg viewBox="0 0 64 48">
        <rect x="18" y="6" width="28" height="36" rx="3" fill="#455a64" stroke="#263238" stroke-width="2"/>
        <line x1="22" y1="14" x2="42" y2="14" stroke="#cfd8dc" stroke-width="2"/>
        <line x1="22" y1="22" x2="42" y2="22" stroke="#cfd8dc" stroke-width="2"/>
        <circle cx="24" cy="33" r="2.5" fill="#69f0ae"/>
      </svg>
    `;
  }
  if (type === 'ap') {
    return `
      <svg viewBox="0 0 64 48">
        <rect x="14" y="22" width="36" height="14" rx="3" fill="#0288d1" stroke="#01579b" stroke-width="2"/>
        <line x1="22" y1="22" x2="18" y2="8" stroke="#01579b" stroke-width="2.5"/>
        <line x1="42" y1="22" x2="46" y2="8" stroke="#01579b" stroke-width="2.5"/>
      </svg>
    `;
  }
  return `
    <svg viewBox="0 0 64 48">
      <rect x="14" y="5" width="36" height="24" rx="2" fill="#90a4ae" stroke="#37474f" stroke-width="2"/>
      <rect x="17" y="8" width="30" height="18" fill="#cfd8dc"/>
      <rect x="26" y="29" width="12" height="4" fill="#607d8b"/>
      <rect x="12" y="34" width="40" height="8" rx="2" fill="#78909c" stroke="#37474f" stroke-width="2"/>
    </svg>
  `;
}

function addDevice(type, model) {
  const count = devices.filter(d => d.type === type).length;
  const prefixMap = {
    router: 'Router',
    switch: 'Switch',
    pc: 'PC',
    laptop: 'Laptop',
    server: 'Server',
    ap: 'AP'
  };
  const namePrefix = prefixMap[type] || 'Dev';
  const id = 'dev_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);

  let ports = {};
  if (type === 'router') {
    ports = {
      'Fa0/0': { ip: '', mask: '255.255.255.0', status: false },
      'Fa0/1': { ip: '', mask: '255.255.255.0', status: false },
      'Se0/0/0': { ip: '', mask: '255.255.255.252', status: false }
    };
  } else if (type === 'switch') {
    ports = {
      'Fa0/1': { status: true },
      'Fa0/2': { status: true },
      'Fa0/3': { status: true },
      'Fa0/4': { status: true }
    };
  } else {
    ports = {
      'Fa0': { ip: '', mask: '255.255.255.0', gateway: '', status: true }
    };
  }

  devices.push({
    id,
    type,
    model,
    name: namePrefix + count,
    x: 90 + (devices.length % 3) * 95,
    y: 85 + Math.floor(devices.length / 3) * 95,
    ports,
    routes: [],     // { network, mask, nextHop }
    ripEnabled: false
  });

  render();
}

function getFreePort(device) {
  const usedPorts = links
    .filter(l => l.from === device.id || l.to === device.id)
    .map(l => (l.from === device.id ? l.fromPort : l.toPort));
  return Object.keys(device.ports).find(p => !usedPorts.includes(p));
}

function isCableValid(devA, devB, cableType) {
  if (cableType === 'console') return false;
  if (cableType === 'serial') {
    return devA.type === 'router' && devB.type === 'router';
  }
  const sameLayer =
    (devA.type === 'router' && devB.type === 'router') ||
    (devA.type === 'switch' && devB.type === 'switch') ||
    (['pc', 'laptop', 'server'].includes(devA.type) && ['pc', 'laptop', 'server'].includes(devB.type)) ||
    (devA.type === 'router' && ['pc', 'laptop', 'server'].includes(devB.type)) ||
    (['pc', 'laptop', 'server'].includes(devA.type) && devB.type === 'router');

  if (sameLayer) return cableType === 'cross';
  return cableType === 'straight' || cableType === 'fiber';
}

function handleLinkTap(link) {
  const d1 = devices.find(d => d.id === link.from);
  const d2 = devices.find(d => d.id === link.to);
  if (!d1 || !d2) return;

  if (currentTool === 'delete') {
    links = links.filter(l => l.id !== link.id);
    setBanner(`Kabel o'chirildi: ${d1.name} (${link.fromPort}) ↔ ${d2.name} (${link.toPort}).`);
    render();
    return;
  }

  const state = checkLinkState(link);
  setBanner(
    `Ulanish: ${d1.name} [${link.fromPort}] ↔ ${d2.name} [${link.toPort}] | Kabel: ${link.cableType} | Holat: ${state.toUpperCase()}. O'chirish uchun ❌ ni bosib simga bosing.`
  );
}

function handleDeviceTap(dev) {
  if (currentTool === 'delete') {
    devices = devices.filter(d => d.id !== dev.id);
    links = links.filter(l => l.from !== dev.id && l.to !== dev.id);
    setBanner(`${dev.name} o'chirildi.`);
    render();
    return;
  }

  if (currentTool === 'cable') {
    if (!pendingLinkDevice) {
      pendingLinkDevice = dev;
      setBanner(`1-qurilma: ${dev.name}. Endi ulanadigan 2-qurilmani bosing.`);
      render();
    } else if (pendingLinkDevice.id !== dev.id) {
      const p1 = getFreePort(pendingLinkDevice);
      const p2 = getFreePort(dev);
      if (!p1 || !p2) {
        setBanner("Xatolik: Qurilmalardan birida bo'sh port qolmagan.");
      } else {
        const newLink = {
          id: 'link_' + Date.now(),
          from: pendingLinkDevice.id,
          fromPort: p1,
          to: dev.id,
          toPort: p2,
          cableType: selectedCableType
        };
        links.push(newLink);
        const state = checkLinkState(newLink);
        setBanner(
          state === 'up'
            ? `${pendingLinkDevice.name} (${p1}) ↔ ${dev.name} (${p2}) ulandi (YASHIL).`
            : `${pendingLinkDevice.name} ↔ ${dev.name} ulandi (QIZIL: kabel turi mos emas yoki port o'chiq).`
        );
      }
      pendingLinkDevice = null;
      render();
    }
    return;
  }

  if (currentTool === 'pdu') {
    if (!pendingPduSource) {
      pendingPduSource = dev;
      setBanner(`Manba: ${dev.name}. Endi manzil qurilmani bosing.`);
      render();
    } else if (pendingPduSource.id !== dev.id) {
      const result = evaluatePing(pendingPduSource, dev);
      logPingResult(pendingPduSource, dev, result.ok, result.reason);
      setBanner(`${pendingPduSource.name} → ${dev.name}: ${result.ok ? 'Successful' : 'Failed'} (${result.reason})`);
      pendingPduSource = null;
      render();
    }
    return;
  }

  openDeviceModal(dev);
}

function checkLinkState(link) {
  const devA = devices.find(d => d.id === link.from);
  const devB = devices.find(d => d.id === link.to);
  if (!devA || !devB) return 'down';

  const validCable = isCableValid(devA, devB, link.cableType);
  const portAOn = devA.ports[link.fromPort]?.status;
  const portBOn = devB.ports[link.toPort]?.status;

  if (validCable && portAOn && portBOn) return 'up';
  return 'down';
}

function getCableStyle(cableType) {
  if (cableType === 'cross') return { stroke: '#111', dash: '6,5' };
  if (cableType === 'fiber') return { stroke: '#f57c00', dash: '0' };
  if (cableType === 'serial') return { stroke: '#d32f2f', dash: '4,3' };
  if (cableType === 'console') return { stroke: '#0288d1', dash: '2,3' };
  return { stroke: '#111', dash: '0' };
}

function render() {
  const devLayer = document.getElementById('devices-layer');
  const svgLayer = document.getElementById('cables-layer');
  devLayer.innerHTML = '';
  svgLayer.innerHTML = '';

  links.forEach(link => {
    const d1 = devices.find(d => d.id === link.from);
    const d2 = devices.find(d => d.id === link.to);
    if (!d1 || !d2) return;

    const state = checkLinkState(link);
    const dotColor = state === 'up' ? '#00c853' : '#d50000';
    const cStyle = getCableStyle(link.cableType);

    // Bosish oson bo'lishi uchun ko'rinmas keng chiziq
    const hitLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    hitLine.setAttribute('x1', d1.x);
    hitLine.setAttribute('y1', d1.y);
    hitLine.setAttribute('x2', d2.x);
    hitLine.setAttribute('y2', d2.y);
    hitLine.setAttribute('stroke', 'transparent');
    hitLine.setAttribute('stroke-width', '14');
    hitLine.style.pointerEvents = 'stroke';
    hitLine.style.cursor = 'pointer';
    hitLine.addEventListener('click', e => {
      e.stopPropagation();
      handleLinkTap(link);
    });
    svgLayer.appendChild(hitLine);

    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', d1.x);
    line.setAttribute('y1', d1.y);
    line.setAttribute('x2', d2.x);
    line.setAttribute('y2', d2.y);
    line.setAttribute('stroke', cStyle.stroke);
    line.setAttribute('stroke-width', '2.2');
    line.style.pointerEvents = 'none';
    if (cStyle.dash !== '0') line.setAttribute('stroke-dasharray', cStyle.dash);
    svgLayer.appendChild(line);

    [
      { x: d1.x + (d2.x - d1.x) * 0.22, y: d1.y + (d2.y - d1.y) * 0.22 },
      { x: d2.x + (d1.x - d2.x) * 0.22, y: d2.y + (d1.y - d2.y) * 0.22 }
    ].forEach(pt => {
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('cx', pt.x);
      dot.setAttribute('cy', pt.y);
      dot.setAttribute('r', '5.5');
      dot.setAttribute('fill', dotColor);
      dot.setAttribute('stroke', '#fff');
      dot.setAttribute('stroke-width', '1');
      dot.style.pointerEvents = 'none';
      svgLayer.appendChild(dot);
    });
  });

  devices.forEach(dev => {
    const el = document.createElement('div');
    el.className = 'device-node';
    if (pendingLinkDevice?.id === dev.id || pendingPduSource?.id === dev.id) {
      el.classList.add('selected-source');
    }
    el.style.left = dev.x + 'px';
    el.style.top = dev.y + 'px';

    const ipText = dev.ports['Fa0']?.ip || '';
    el.innerHTML = `
      <div class="device-icon-box">${getDeviceSvg(dev.type)}</div>
      <div class="device-label">${dev.name}</div>
      <div class="device-model-sub">${dev.model}</div>
      <div class="device-ip">${ipText}</div>
    `;

    let moved = false;
    let startX = 0;
    let startY = 0;
    let origX = dev.x;
    let origY = dev.y;

    const onPointerMove = e => {
      const cx = e.clientX;
      const cy = e.clientY;
      if (Math.abs(cx - startX) > 6 || Math.abs(cy - startY) > 6) {
        moved = true;
      }
      if (moved) {
        dev.x = origX + (cx - startX) / scale;
        dev.y = origY + (cy - startY) / scale;
        render();
      }
    };

    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      if (!moved) {
        handleDeviceTap(dev);
      }
    };

    el.addEventListener('pointerdown', e => {
      e.stopPropagation();
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      origX = dev.x;
      origY = dev.y;
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
    });

    devLayer.appendChild(el);
  });
}

function openDeviceModal(dev) {
  activeDeviceId = dev.id;
  document.getElementById('modal-title').innerText = `${dev.name} (${dev.model})`;
  document.getElementById('device-modal').classList.remove('hidden');
  switchTab('config');
  renderConfigTab(dev);
  resetCli(dev);
}

function closeModal() {
  document.getElementById('device-modal').classList.add('hidden');
  activeDeviceId = null;
  render();
}

function switchTab(tab) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.tab-body').forEach(b => b.classList.add('hidden'));
  if (tab === 'config') {
    document.querySelectorAll('.tab-btn')[0].classList.add('active');
    document.getElementById('tab-config').classList.remove('hidden');
  } else {
    document.querySelectorAll('.tab-btn')[1].classList.add('active');
    document.getElementById('tab-cli').classList.remove('hidden');
  }
}

function renderConfigTab(dev) {
  const container = document.getElementById('tab-config');
  container.innerHTML = '';

  Object.entries(dev.ports).forEach(([portName, info]) => {
    const card = document.createElement('div');
    card.className = 'port-card';
    card.innerHTML = `
      <strong>Interfeys: ${portName}</strong>
      ${dev.type === 'router' ? `
        <label>
          <input type="checkbox" ${info.status ? 'checked' : ''} onchange="togglePort('${portName}', this.checked)" />
          Port Status (On / Yoqish)
        </label>
      ` : ''}
      ${dev.type !== 'switch' && dev.type !== 'ap' ? `
        <label>IPv4 Address:
          <input type="text" value="${info.ip || ''}" placeholder="192.168.1.1" onchange="updateIp('${portName}', 'ip', this.value)" />
        </label>
        <label>Subnet Mask:
          <input type="text" value="${info.mask || '255.255.255.0'}" onchange="updateIp('${portName}', 'mask', this.value)" />
        </label>
      ` : ''}
      ${['pc', 'laptop', 'server'].includes(dev.type) ? `
        <label>Default Gateway:
          <input type="text" value="${info.gateway || ''}" placeholder="192.168.1.254" onchange="updateIp('${portName}', 'gateway', this.value)" />
        </label>
      ` : ''}
    `;
    container.appendChild(card);
  });

  if (dev.type === 'router') {
    const routeCard = document.createElement('div');
    routeCard.className = 'port-card';
    const existingRoutes = (dev.routes || []).map(r => `${r.network} (${r.mask}) → via ${r.nextHop}`).join('<br>') || "Static route yo'q";
    routeCard.innerHTML = `
      <strong>Marshrutlash (Static Route / RIP)</strong>
      <div style="font-size:11px; color:#333; margin:4px 0;">
        RIP holati: <b>${dev.ripEnabled ? 'Yoqilgan' : "O'chiq"}</b><br>
        ${existingRoutes}
      </div>
      <label>Tarmoq (Network):
        <input type="text" id="sr-net" placeholder="192.168.2.0" />
      </label>
      <label>Next Hop IP:
        <input type="text" id="sr-nh" placeholder="10.0.0.2" />
      </label>
      <button onclick="addStaticRouteUi()" style="margin-top:6px; padding:5px 10px; cursor:pointer;">Static Route qo'shish</button>
    `;
    container.appendChild(routeCard);
  }
}

function addStaticRouteUi() {
  const dev = devices.find(d => d.id === activeDeviceId);
  if (!dev) return;
  const net = document.getElementById('sr-net').value.trim();
  const nh = document.getElementById('sr-nh').value.trim();
  if (!net || !nh) return;
  dev.routes = dev.routes || [];
  dev.routes.push({ network: net, mask: '255.255.255.0', nextHop: nh });
  renderConfigTab(dev);
}

function togglePort(portName, isOn) {
  const dev = devices.find(d => d.id === activeDeviceId);
  if (dev) {
    dev.ports[portName].status = isOn;
    render();
  }
}

function updateIp(portName, field, val) {
  const dev = devices.find(d => d.id === activeDeviceId);
  if (dev) {
    dev.ports[portName][field] = val.trim();
    render();
  }
}

// IP va Subnet yordamchi funksiyalari
function ipToInt(ip) {
  const parts = (ip || '').trim().split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (let p of parts) {
    const n = Number(p);
    if (!Number.isInteger(n) || n < 0 || n > 255 || p === '') return null;
    num = (num << 8) + n;
  }
  return num >>> 0;
}

function sameSubnet(ip1, ip2, mask = '255.255.255.0') {
  const a = ipToInt(ip1);
  const b = ipToInt(ip2);
  const m = ipToInt(mask) ?? ipToInt('255.255.255.0');
  if (a === null || b === null || m === null) return false;
  return ((a & m) >>> 0) === ((b & m) >>> 0);
}

function getNetworkAddress(ip, mask = '255.255.255.0') {
  const a = ipToInt(ip);
  const m = ipToInt(mask) ?? ipToInt('255.255.255.0');
  if (a === null || m === null) return null;
  const net = (a & m) >>> 0;
  return [(net >>> 24) & 255, (net >>> 16) & 255, (net >>> 8) & 255, net & 255].join('.');
}

function getPrimaryIp(dev) {
  for (let p of Object.values(dev.ports || {})) {
    if (p.ip && ipToInt(p.ip) !== null) return p.ip.trim();
  }
  return null;
}

function isLayer2Connected(srcId, dstId) {
  const visited = new Set([srcId]);
  const queue = [srcId];
  while (queue.length > 0) {
    const curr = queue.shift();
    if (curr === dstId) return true;
    const currDev = devices.find(d => d.id === curr);
    if (!currDev) continue;
    links.forEach(l => {
      if (checkLinkState(l) === 'up') {
        const next = l.from === curr ? l.to : l.to === curr ? l.from : null;
        if (!next || visited.has(next)) return;
        const nextDev = devices.find(d => d.id === next);
        if (!nextDev) return;
        // L2 switch/ap orqali o'tish yoki bevosita qo'shni qurilma
        if (currDev.type === 'switch' || currDev.type === 'ap' || nextDev.type === 'switch' || nextDev.type === 'ap' || curr === srcId) {
          visited.add(next);
          queue.push(next);
        }
      }
    });
  }
  return false;
}

function evaluatePing(src, dst) {
  const srcIp = getPrimaryIp(src);
  const dstIp = getPrimaryIp(dst);
  if (!srcIp) return { ok: false, reason: `${src.name} da IPv4 manzil yo'q` };
  if (!dstIp) return { ok: false, reason: `${dst.name} da IPv4 manzil yo'q` };

  const srcMask = Object.values(src.ports).find(p => p.ip)?.mask || '255.255.255.0';

  // 1) Bitta tarmoq (subnet) ichida bo'lsa
  if (sameSubnet(srcIp, dstIp, srcMask)) {
    if (isLayer2Connected(src.id, dst.id)) {
      return { ok: true, reason: `Bitta tarmoq (${srcIp} ↔ ${dstIp}) yetib bordi` };
    }
    return { ok: false, reason: "Fizik ulanish yoki port holati (UP) yetarli emas" };
  }

  // 2) Boshqa tarmoq bo'lsa — Default Gateway va Router tekshiruvi
  const gw = src.ports['Fa0']?.gateway?.trim();
  if (!gw || !sameSubnet(srcIp, gw, srcMask)) {
    return { ok: false, reason: "Default Gateway noto'g'ri yoki kiritilmagan" };
  }

  const gwRouter = devices.find(d =>
    d.type === 'router' && Object.values(d.ports).some(p => p.status && p.ip === gw)
  );
  if (!gwRouter) {
    return { ok: false, reason: `Gateway (${gw}) router porti yoqilmagan yoki topilmadi` };
  }

  // Routerlar orasida marshrut (bevosita ulangan subnet, static route yoki RIP) bormi
  const dstNet = getNetworkAddress(dstIp, '255.255.255.0');
  const visitedRouters = new Set([gwRouter.id]);
  const rQueue = [gwRouter.id];

  while (rQueue.length > 0) {
    const rId = rQueue.shift();
    const rDev = devices.find(d => d.id === rId);
    if (!rDev) continue;

    // Router o'z portlarida dstIp tarmog'iga ega bo'lsa
    const directlyHasDst = Object.values(rDev.ports).some(
      p => p.status && p.ip && sameSubnet(p.ip, dstIp, p.mask || '255.255.255.0')
    );
    if (directlyHasDst) {
      return { ok: true, reason: `Marshrut orqali ${dstIp} ga yetib bordi` };
    }

    // Static route yoki RIP yoqilgan bo'lsa qo'shni routerlarga o'tish
    const hasExplicitRoute =
      rDev.ripEnabled ||
      (rDev.routes || []).some(rt => rt.network === dstNet);

    if (hasExplicitRoute) {
      links.forEach(l => {
        if (checkLinkState(l) === 'up') {
          const nextId = l.from === rId ? l.to : l.to === rId ? l.from : null;
          const nextDev = devices.find(d => d.id === nextId);
          if (nextDev && nextDev.type === 'router' && !visitedRouters.has(nextId)) {
            visitedRouters.add(nextId);
            rQueue.push(nextId);
          }
        }
      });
    }
  }

  return { ok: false, reason: `Routerda ${dstNet} tarmog'iga marshrut (ip route / rip) yo'q` };
}

function logPingResult(src, dst, success, reason) {
  const srcIp = getPrimaryIp(src) || "IP yo'q";
  const dstIp = getPrimaryIp(dst) || "IP yo'q";
  const tbody = document.getElementById('pdu-log');
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td class="${success ? 'status-ok' : 'status-fail'}">${success ? 'Successful' : 'Failed'}</td>
    <td>${src.name} (${srcIp})</td>
    <td>${dst.name} (${dstIp})</td>
    <td>${reason}</td>
  `;
  tbody.prepend(tr);
}

// Kengaytirilgan Cisco CLI
function resetCli(dev) {
  cliMode = 'user';
  cliActiveIface = null;
  document.getElementById('cli-output').innerText =
    `Cisco IOS Software (${dev.model})\n` +
    `Buyruqlar: enable, conf t, hostname, int fa0/0, ip address, no shutdown, shutdown, ip route, router rip, show ip int br, ping <ip>\n\n`;
  updateCliPrompt(dev);
}

function updateCliPrompt(dev) {
  const p = document.getElementById('cli-prompt');
  if (cliMode === 'user') p.innerText = `${dev.name}>`;
  else if (cliMode === 'priv') p.innerText = `${dev.name}#`;
  else if (cliMode === 'config') p.innerText = `${dev.name}(config)#`;
  else if (cliMode === 'if') p.innerText = `${dev.name}(config-if)#`;
  else if (cliMode === 'rip') p.innerText = `${dev.name}(config-router)#`;
}

function handleCliKey(e) {
  if (e.key !== 'Enter') return;
  const input = document.getElementById('cli-input');
  const cmd = input.value.trim();
  input.value = '';
  const dev = devices.find(d => d.id === activeDeviceId);
  if (!dev || !cmd) return;

  const out = document.getElementById('cli-output');
  out.innerText += `${document.getElementById('cli-prompt').innerText} ${cmd}\n`;

  const low = cmd.toLowerCase();
  if (low === 'enable' || low === 'en') {
    cliMode = 'priv';
  } else if (low === 'disable') {
    cliMode = 'user';
  } else if (low === 'configure terminal' || low === 'conf t') {
    if (cliMode === 'priv') cliMode = 'config';
    else out.innerText += `% Avval 'enable' kiriting\n`;
  } else if (low.startsWith('hostname ')) {
    if (cliMode === 'config') {
      const newName = cmd.split(/\s+/)[1];
      if (newName) {
        dev.name = newName;
        document.getElementById('modal-title').innerText = `${dev.name} (${dev.model})`;
        render();
      }
    }
  } else if (low.startsWith('int ') || low.startsWith('interface ')) {
    if (cliMode === 'config') {
      const raw = cmd.split(/\s+/)[1] || '';
      const matched = Object.keys(dev.ports).find(k => k.toLowerCase() === raw.toLowerCase());
      if (matched) {
        cliActiveIface = matched;
        cliMode = 'if';
      } else {
        out.innerText += `% Invalid interface\n`;
      }
    }
  } else if (low === 'no shutdown' || low === 'no sh') {
    if (cliMode === 'if' && cliActiveIface) {
      dev.ports[cliActiveIface].status = true;
      out.innerText += `%LINK-5-CHANGED: Interface ${cliActiveIface}, changed state to up\n`;
      renderConfigTab(dev);
      render();
    }
  } else if (low === 'shutdown' || low === 'sh') {
    if (cliMode === 'if' && cliActiveIface) {
      dev.ports[cliActiveIface].status = false;
      out.innerText += `%LINK-5-CHANGED: Interface ${cliActiveIface}, changed state to administratively down\n`;
      renderConfigTab(dev);
      render();
    }
  } else if (low.startsWith('ip address ')) {
    if (cliMode === 'if' && cliActiveIface) {
      const parts = cmd.split(/\s+/);
      dev.ports[cliActiveIface].ip = parts[2] || '';
      dev.ports[cliActiveIface].mask = parts[3] || '255.255.255.0';
      out.innerText += `IP sozlandi: ${dev.ports[cliActiveIface].ip} ${dev.ports[cliActiveIface].mask}\n`;
      renderConfigTab(dev);
      render();
    }
  } else if (low.startsWith('ip route ')) {
    if (cliMode === 'config') {
      const parts = cmd.split(/\s+/);
      const net = parts[2];
      const mask = parts[3] || '255.255.255.0';
      const nh = parts[4];
      if (net && nh) {
        dev.routes = dev.routes || [];
        dev.routes.push({ network: net, mask, nextHop: nh });
        out.innerText += `Static route qo'shildi: ${net} via ${nh}\n`;
        renderConfigTab(dev);
      }
    }
  } else if (low === 'router rip') {
    if (cliMode === 'config') {
      dev.ripEnabled = true;
      cliMode = 'rip';
      out.innerText += `RIP yoqildi\n`;
    }
  } else if (low.startsWith('show ip int') || low.startsWith('sh ip int')) {
    out.innerText += `Interface              IP-Address      Status\n`;
    Object.entries(dev.ports).forEach(([pName, pInfo]) => {
      const st = pInfo.status ? 'up' : 'down';
      out.innerText += `${pName.padEnd(22)} ${(pInfo.ip || 'unassigned').padEnd(15)} ${st}\n`;
    });
  } else if (low.startsWith('ping ')) {
    const targetIp = cmd.split(/\s+/)[1];
    const targetDev = devices.find(d => Object.values(d.ports).some(p => p.ip === targetIp));
    if (!targetDev) {
      out.innerText += `Sending 5, 100-byte ICMP Echos to ${targetIp}:\n.....\nSuccess rate is 0 percent (0/5)\n`;
    } else {
      const res = evaluatePing(dev, targetDev);
      logPingResult(dev, targetDev, res.ok, res.reason);
      out.innerText += res.ok
        ? `Sending 5, 100-byte ICMP Echos to ${targetIp}:\n!!!!!\nSuccess rate is 100 percent (5/5) — ${res.reason}\n`
        : `Sending 5, 100-byte ICMP Echos to ${targetIp}:\n.....\nSuccess rate is 0 percent (0/5) — ${res.reason}\n`;
    }
  } else if (low === 'exit') {
    if (cliMode === 'if' || cliMode === 'rip') cliMode = 'config';
    else if (cliMode === 'config') cliMode = 'priv';
    else if (cliMode === 'priv') cliMode = 'user';
  } else {
    out.innerText += `% Unknown command: "${cmd}"\n`;
  }

  updateCliPrompt(dev);
  out.scrollTop = out.scrollHeight;
}

function clearWorkspace() {
  devices = [];
  links = [];
  pendingLinkDevice = null;
  pendingPduSource = null;
  document.getElementById('pdu-log').innerHTML = '';
  setBanner('Ish maydoni tozalandi.');
  render();
}
