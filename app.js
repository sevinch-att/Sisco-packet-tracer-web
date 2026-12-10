let devices = [];
let links = [];
let currentTool = 'select';
let selectedCableType = null;
let pendingLinkDevice = null;
let pendingPduSource = null;
let activeDeviceId = null;
let scale = 1;
let cliMode = 'user'; // user, priv, config, if
let cliActiveIface = null;

function setTool(tool) {
  currentTool = tool;
  selectedCableType = null;
  pendingLinkDevice = null;
  pendingPduSource = null;
  document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.palette-items button').forEach(b => b.classList.remove('selected-cable'));
  const btn = document.getElementById('tool-' + tool);
  if (btn) btn.classList.add('active');
}

function selectCable(type) {
  currentTool = 'cable';
  selectedCableType = type;
  pendingLinkDevice = null;
  document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.palette-items button').forEach(b => b.classList.remove('selected-cable'));
  document.getElementById('cable-' + type).classList.add('selected-cable');
}

function zoomCanvas(delta) {
  scale = Math.min(1.6, Math.max(0.5, scale + delta));
  document.getElementById('canvas-area').style.transform = `scale(${scale})`;
}

function addDevice(type, model, customX = null, customY = null) {
  const count = devices.filter(d => d.type === type).length;
  const namePrefix = type === 'router' ? 'Router' : type === 'switch' ? 'Switch' : 'PC';
  const id = 'dev_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);

  let ports = {};
  if (type === 'router') {
    ports = {
      'Fa0/0': { ip: '', mask: '255.255.255.0', status: false },
      'Fa0/1': { ip: '', mask: '255.255.255.0', status: false },
      'Fa1/0': { ip: '', mask: '255.255.255.0', status: false }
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
    x: customX ?? (120 + (devices.length % 4) * 110),
    y: customY ?? (100 + Math.floor(devices.length / 4) * 110),
    ports
  });

  render();
  return id;
}

function getFreePort(device) {
  const usedPorts = links
    .filter(l => l.from === device.id || l.to === device.id)
    .map(l => (l.from === device.id ? l.fromPort : l.toPort));
  return Object.keys(device.ports).find(p => !usedPorts.includes(p));
}

function isCableValid(devA, devB, cableType) {
  const sameLayer =
    (devA.type === 'router' && devB.type === 'router') ||
    (devA.type === 'pc' && devB.type === 'pc') ||
    (devA.type === 'switch' && devB.type === 'switch') ||
    (devA.type === 'router' && devB.type === 'pc') ||
    (devA.type === 'pc' && devB.type === 'router');

  if (sameLayer) return cableType === 'cross';
  return cableType === 'straight';
}

function handleDeviceClick(dev) {
  if (currentTool === 'delete') {
    devices = devices.filter(d => d.id !== dev.id);
    links = links.filter(l => l.from !== dev.id && l.to !== dev.id);
    render();
    return;
  }

  if (currentTool === 'cable') {
    if (!pendingLinkDevice) {
      pendingLinkDevice = dev;
    } else if (pendingLinkDevice.id !== dev.id) {
      const p1 = getFreePort(pendingLinkDevice);
      const p2 = getFreePort(dev);
      if (!p1 || !p2) {
        alert("Qurilmada bo'sh port qolmagan!");
      } else {
        links.push({
          id: 'link_' + Date.now(),
          from: pendingLinkDevice.id,
          fromPort: p1,
          to: dev.id,
          toPort: p2,
          cableType: selectedCableType
        });
      }
      pendingLinkDevice = null;
      render();
    }
    return;
  }

  if (currentTool === 'pdu') {
    if (!pendingPduSource) {
      pendingPduSource = dev;
    } else if (pendingPduSource.id !== dev.id) {
      simulatePing(pendingPduSource, dev);
      pendingPduSource = null;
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
    const color = state === 'up' ? '#00c853' : '#d50000';
    const dash = link.cableType === 'cross' ? '6,5' : '0';

    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', d1.x);
    line.setAttribute('y1', d1.y);
    line.setAttribute('x2', d2.x);
    line.setAttribute('y2', d2.y);
    line.setAttribute('stroke', '#222');
    line.setAttribute('stroke-width', '2');
    if (dash !== '0') line.setAttribute('stroke-dasharray', dash);
    svgLayer.appendChild(line);

    // Chiroqchalar (yashil yoki qizil doirachalar)
    [
      { x: d1.x + (d2.x - d1.x) * 0.18, y: d1.y + (d2.y - d1.y) * 0.18 },
      { x: d2.x + (d1.x - d2.x) * 0.18, y: d2.y + (d1.y - d2.y) * 0.18 }
    ].forEach(pt => {
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('cx', pt.x);
      dot.setAttribute('cy', pt.y);
      dot.setAttribute('r', '5');
      dot.setAttribute('fill', color);
      svgLayer.appendChild(dot);
    });
  });

  devices.forEach(dev => {
    const el = document.createElement('div');
    el.className = 'device-node';
    el.style.left = dev.x + 'px';
    el.style.top = dev.y + 'px';

    const ipText = dev.type === 'pc' ? (dev.ports['Fa0'].ip || '') : '';
    el.innerHTML = `
      <div class="device-icon icon-${dev.type}">${dev.model}</div>
      <div class="device-label">${dev.name}</div>
      <div class="device-ip">${ipText}</div>
    `;

    // Sudrash (Drag - ham sichqoncha, ham telefon barmog'i uchun)
    let moved = false;
    const startDrag = (startX, startY) => {
      moved = false;
      const origX = dev.x;
      const origY = dev.y;

      const onMove = (cx, cy) => {
        if (Math.abs(cx - startX) > 4 || Math.abs(cy - startY) > 4) moved = true;
        dev.x = origX + (cx - startX) / scale;
        dev.y = origY + (cy - startY) / scale;
        render();
      };

      const mouseMove = e => onMove(e.clientX, e.clientY);
      const touchMove = e => onMove(e.touches[0].clientX, e.touches[0].clientY);

      const endDrag = () => {
        window.removeEventListener('mousemove', mouseMove);
        window.removeEventListener('mouseup', endDrag);
        window.removeEventListener('touchmove', touchMove);
        window.removeEventListener('touchend', endDrag);
        if (!moved) handleDeviceClick(dev);
      };

      window.addEventListener('mousemove', mouseMove);
      window.addEventListener('mouseup', endDrag);
      window.addEventListener('touchmove', touchMove);
      window.addEventListener('touchend', endDrag);
    };

    el.addEventListener('mousedown', e => startDrag(e.clientX, e.clientY));
    el.addEventListener('touchstart', e => {
      e.preventDefault();
      startDrag(e.touches[0].clientX, e.touches[0].clientY);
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
      ${dev.type !== 'pc' ? `
        <label>
          <input type="checkbox" ${info.status ? 'checked' : ''} onchange="togglePort('${portName}', this.checked)" />
          Port Status (On / Yoqish)
        </label>
      ` : ''}
      ${dev.type !== 'switch' ? `
        <label>IPv4 Address:
          <input type="text" value="${info.ip || ''}" placeholder="192.168.1.1" onchange="updateIp('${portName}', 'ip', this.value)" />
        </label>
        <label>Subnet Mask:
          <input type="text" value="${info.mask || '255.255.255.0'}" onchange="updateIp('${portName}', 'mask', this.value)" />
        </label>
      ` : ''}
      ${dev.type === 'pc' ? `
        <label>Default Gateway:
          <input type="text" value="${info.gateway || ''}" placeholder="192.168.1.254" onchange="updateIp('${portName}', 'gateway', this.value)" />
        </label>
      ` : ''}
    `;
    container.appendChild(card);
  });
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

// Oddiy Cisco CLI
function resetCli(dev) {
  cliMode = 'user';
  cliActiveIface = null;
  document.getElementById('cli-output').innerText = `Cisco IOS Software (${dev.model})\nTayyor. Buyruq kiriting (enable, conf t, int fa0/0, ip address ..., no shutdown)\n\n`;
  updateCliPrompt(dev);
}

function updateCliPrompt(dev) {
  const p = document.getElementById('cli-prompt');
  if (cliMode === 'user') p.innerText = `${dev.name}>`;
  else if (cliMode === 'priv') p.innerText = `${dev.name}#`;
  else if (cliMode === 'config') p.innerText = `${dev.name}(config)#`;
  else if (cliMode === 'if') p.innerText = `${dev.name}(config-if)#`;
}

function handleCliKey(e) {
  if (e.key !== 'Enter') return;
  const input = document.getElementById('cli-input');
  const cmd = input.value.trim();
  input.value = '';
  const dev = devices.find(d => d.id === activeDeviceId);
  if (!dev) return;

  const out = document.getElementById('cli-output');
  out.innerText += `${document.getElementById('cli-prompt').innerText} ${cmd}\n`;

  const low = cmd.toLowerCase();
  if (low === 'enable' || low === 'en') {
    cliMode = 'priv';
  } else if (low === 'configure terminal' || low === 'conf t') {
    if (cliMode === 'priv') cliMode = 'config';
  } else if (low.startsWith('int ') || low.startsWith('interface ')) {
    if (cliMode === 'config') {
      const raw = cmd.split(' ')[1] || '';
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
      render();
    }
  } else if (low.startsWith('ip address ')) {
    if (cliMode === 'if' && cliActiveIface) {
      const parts = cmd.split(' ');
      dev.ports[cliActiveIface].ip = parts[2] || '';
      dev.ports[cliActiveIface].mask = parts[3] || '255.255.255.0';
      renderConfigTab(dev);
    }
  } else if (low === 'exit') {
    if (cliMode === 'if') cliMode = 'config';
    else if (cliMode === 'config') cliMode = 'priv';
  }

  updateCliPrompt(dev);
  out.scrollTop = out.scrollHeight;
}

// Tarmoq bo'ylab yo'lni tekshirish (BFS)
function simulatePing(src, dst) {
  const visited = new Set([src.id]);
  const queue = [src.id];
  let reached = false;

  while (queue.length > 0) {
    const curr = queue.shift();
    if (curr === dst.id) {
      reached = true;
      break;
    }
    links.forEach(l => {
      if (checkLinkState(l) === 'up') {
        const next = l.from === curr ? l.to : l.to === curr ? l.from : null;
        if (next && !visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    });
  }

  const srcIp = Object.values(src.ports).find(p => p.ip)?.ip || 'IP yo\'q';
  const dstIp = Object.values(dst.ports).find(p => p.ip)?.ip || 'IP yo\'q';
  const hasIps = srcIp !== 'IP yo\'q' && dstIp !== 'IP yo\'q';
  const success = reached && hasIps;

  const tbody = document.getElementById('pdu-log');
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td class="${success ? 'status-ok' : 'status-fail'}">${success ? 'Successful' : 'Failed'}</td>
    <td>${src.name} (${srcIp})</td>
    <td>${dst.name} (${dstIp})</td>
    <td>${!reached ? 'Kabel uzilgan yoki port o\'chiq' : !hasIps ? 'IP manzil berilmagan' : 'Paket yetib bordi'}</td>
  `;
  tbody.prepend(tr);
}

function clearWorkspace() {
  devices = [];
  links = [];
  document.getElementById('pdu-log').innerHTML = '';
  render();
}

// 1-Topshiriq shabloni (3 ta Router 2911)
function loadTemplate1() {
  clearWorkspace();
  const r0 = addDevice('router', '2911', 150, 70);
  const r1 = addDevice('router', '2911', 270, 120);
  const r2 = addDevice('router', '2911', 400, 75);

  const s0 = addDevice('switch', '2960-24TT', 130, 210);
  const s1 = addDevice('switch', '2960-24TT', 270, 220);
  const s2 = addDevice('switch', '2960-24TT', 410, 210);

  const pc0 = addDevice('pc', 'PC-PT', 90, 320);
  const pc1 = addDevice('pc', 'PC-PT', 170, 320);
  const pc2 = addDevice('pc', 'PC-PT', 240, 330);
  const pc3 = addDevice('pc', 'PC-PT', 305, 330);
  const pc4 = addDevice('pc', 'PC-PT', 380, 320);
  const pc5 = addDevice('pc', 'PC-PT', 450, 320);

  const setIp = (id, port, ip, gw = '', st = true) => {
    const d = devices.find(x => x.id === id);
    d.ports[port] = { ip, mask: '255.255.255.0', gateway: gw, status: st };
  };

  setIp(pc0, 'Fa0', '192.168.10.10', '192.168.10.1');
  setIp(pc1, 'Fa0', '192.168.10.20', '192.168.10.1');
  setIp(pc2, 'Fa0', '192.168.20.10', '192.168.20.1');
  setIp(pc3, 'Fa0', '192.168.20.20', '192.168.20.1');
  setIp(pc4, 'Fa0', '192.168.30.10', '192.168.30.1');
  setIp(pc5, 'Fa0', '192.168.30.20', '192.168.30.1');

  setIp(r0, 'Fa0/0', '10.0.0.1', '', true);
  setIp(r0, 'Fa0/1', '10.0.1.1', '', true);
  setIp(r1, 'Fa0/0', '10.0.0.2', '', true);
  setIp(r1, 'Fa0/1', '10.0.2.1', '', true);
  setIp(r2, 'Fa0/0', '10.0.1.2', '', true);
  setIp(r2, 'Fa0/1', '10.0.2.2', '', true);

  const connect = (a, b, type) => {
    const da = devices.find(x => x.id === a);
    const db = devices.find(x => x.id === b);
    links.push({ id: 'l_' + Math.random(), from: a, fromPort: getFreePort(da), to: b, toPort: getFreePort(db), cableType: type });
  };

  connect(r0, r1, 'cross');
  connect(r0, r2, 'cross');
  connect(r1, r2, 'cross');
  connect(r0, s0, 'straight');
  connect(r1, s1, 'straight');
  connect(r2, s2, 'straight');
  connect(s0, pc0, 'straight');
  connect(s0, pc1, 'straight');
  connect(s1, pc2, 'straight');
  connect(s1, pc3, 'straight');
  connect(s2, pc4, 'straight');
  connect(s2, pc5, 'straight');

  render();
}

// 2-Topshiriq shabloni (2 ta Router 1841)
function loadTemplate2() {
  clearWorkspace();
  const r0 = addDevice('router', '1841', 180, 90);
  const r1 = addDevice('router', '1841', 380, 90);
  const s0 = addDevice('switch', '2960-24TT', 180, 200);
  const s1 = addDevice('switch', '2960-24TT', 380, 200);
  const pc0 = addDevice('pc', 'PC-PT', 120, 310);
  const pc1 = addDevice('pc', 'PC-PT', 230, 310);
  const pc2 = addDevice('pc', 'PC-PT', 330, 310);
  const pc3 = addDevice('pc', 'PC-PT', 440, 310);

  const setIp = (id, port, ip, gw = '', st = true) => {
    const d = devices.find(x => x.id === id);
    d.ports[port] = { ip, mask: '255.255.255.0', gateway: gw, status: st };
  };

  setIp(r0, 'Fa0/0', '10.0.0.1', '', true);
  setIp(r0, 'Fa0/1', '192.168.0.1', '', true);
  setIp(r1, 'Fa0/0', '10.0.0.2', '', true);
  setIp(r1, 'Fa0/1', '192.168.2.1', '', true);

  setIp(pc0, 'Fa0', '192.168.0.2', '192.168.0.1');
  setIp(pc1, 'Fa0', '192.168.0.3', '192.168.0.1');
  setIp(pc2, 'Fa0', '192.168.2.2', '192.168.2.1');
  setIp(pc3, 'Fa0', '192.168.2.3', '192.168.2.1');

  const connect = (a, b, type) => {
    const da = devices.find(x => x.id === a);
    const db = devices.find(x => x.id === b);
    links.push({ id: 'l_' + Math.random(), from: a, fromPort: getFreePort(da), to: b, toPort: getFreePort(db), cableType: type });
  };

  connect(r0, r1, 'cross');
  connect(r0, s0, 'straight');
  connect(r1, s1, 'straight');
  connect(s0, pc0, 'straight');
  connect(s0, pc1, 'straight');
  connect(s1, pc2, 'straight');
  connect(s1, pc3, 'straight');

  render();
}

