let devices = [];
let links = [];
let currentTool = 'select';
let selectedCableType = null;
let pendingLinkDevice = null;
let pendingPduSource = null;
let activeDeviceId = null;
let scale = 1;
let cliMode = 'user';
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

  if (tool === 'select') setBanner('Rejim: Tanlash / Surish. Qurilmani suring, sozlash uchun bosing.');
  if (tool === 'pdu') setBanner('Rejim: Ping (PDU). 1-kompyuterni bosing, keyin 2-kompyuterni bosing.');
  if (tool === 'delete') setBanner("Rejim: O'chirish. O'chirmoqchi bo'lgan qurilmani bosing.");
  render();
}

function selectCable(type) {
  currentTool = 'cable';
  selectedCableType = type;
  pendingLinkDevice = null;
  document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.palette-items button').forEach(b => b.classList.remove('selected-cable'));
  document.getElementById('cable-' + type).classList.add('selected-cable');
  const label = type === 'straight' ? 'Straight-Through' : 'Cross-Over';
  setBanner(`Kabel tanlandi (${label}): 1-qurilmani bosing, keyin 2-qurilmani bosing.`);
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
  return `
    <svg viewBox="0 0 64 48">
      <rect x="14" y="5" width="36" height="24" rx="2" fill="#90a4ae" stroke="#37474f" stroke-width="2"/>
      <rect x="17" y="8" width="30" height="18" fill="#cfd8dc"/>
      <rect x="26" y="29" width="12" height="4" fill="#607d8b"/>
      <rect x="12" y="34" width="40" height="8" rx="2" fill="#78909c" stroke="#37474f" stroke-width="2"/>
    </svg>
  `;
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
    x: customX ?? (90 + (devices.length % 3) * 95),
    y: customY ?? (85 + Math.floor(devices.length / 3) * 95),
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
            : `${pendingLinkDevice.name} ↔ ${dev.name} ulandi (QIZIL: kabel turi noto'g'ri yoki Router porti o'chiq).`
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
      setBanner(`Manba: ${dev.name}. Endi manzil (Destination) qurilmani bosing.`);
      render();
    } else if (pendingPduSource.id !== dev.id) {
      simulatePing(pendingPduSource, dev);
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
    line.setAttribute('stroke', '#111');
    line.setAttribute('stroke-width', '2.2');
    if (dash !== '0') line.setAttribute('stroke-dasharray', dash);
    svgLayer.appendChild(line);

    [
      { x: d1.x + (d2.x - d1.x) * 0.22, y: d1.y + (d2.y - d1.y) * 0.22 },
      { x: d2.x + (d1.x - d2.x) * 0.22, y: d2.y + (d1.y - d2.y) * 0.22 }
    ].forEach(pt => {
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('cx', pt.x);
      dot.setAttribute('cy', pt.y);
      dot.setAttribute('r', '5.5');
      dot.setAttribute('fill', color);
      dot.setAttribute('stroke', '#fff');
      dot.setAttribute('stroke-width', '1');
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

    const ipText = dev.type === 'pc' ? (dev.ports['Fa0'].ip || '') : '';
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

function resetCli(dev) {
  cliMode = 'user';
  cliActiveIface = null;
  document.getElementById('cli-output').innerText = `Cisco IOS Software (${dev.model})\nBuyruqlar: enable, conf t, int fa0/0, ip address ..., no shutdown\n\n`;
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

  const srcIp = Object.values(src.ports).find(p => p.ip)?.ip || "IP yo'q";
  const dstIp = Object.values(dst.ports).find(p => p.ip)?.ip || "IP yo'q";
  const hasIps = srcIp !== "IP yo'q" && dstIp !== "IP yo'q";
  const success = reached && hasIps;

  const tbody = document.getElementById('pdu-log');
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td class="${success ? 'status-ok' : 'status-fail'}">${success ? 'Successful' : 'Failed'}</td>
    <td>${src.name} (${srcIp})</td>
    <td>${dst.name} (${dstIp})</td>
    <td>${!reached ? "Kabel uzilgan yoki port o'chiq" : !hasIps ? 'IP manzil berilmagan' : 'Paket yetib bordi'}</td>
  `;
  tbody.prepend(tr);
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

function loadTemplate1() {
  clearWorkspace();
  const r0 = addDevice('router', '2911', 120, 55);
  const r1 = addDevice('router', '2911', 210, 95);
  const r2 = addDevice('router', '2911', 300, 55);

  const s0 = addDevice('switch', '2960-24TT', 105, 165);
  const s1 = addDevice('switch', '2960-24TT', 210, 175);
  const s2 = addDevice('switch', '2960-24TT', 315, 165);

  const pc0 = addDevice('pc', 'PC-PT', 75, 250);
  const pc1 = addDevice('pc', 'PC-PT', 140, 250);
  const pc2 = addDevice('pc', 'PC-PT', 185, 260);
  const pc3 = addDevice('pc', 'PC-PT', 245, 260);
  const pc4 = addDevice('pc', 'PC-PT', 285, 250);
  const pc5 = addDevice('pc', 'PC-PT', 345, 250);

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

  setBanner('1-Topshiriq shabloni yuklandi.');
  render();
}

function loadTemplate2() {
  clearWorkspace();
  const r0 = addDevice('router', '1841', 135, 70);
  const r1 = addDevice('router', '1841', 285, 70);
  const s0 = addDevice('switch', '2960-24TT', 135, 160);
  const s1 = addDevice('switch', '2960-24TT', 285, 160);
  const pc0 = addDevice('pc', 'PC-PT', 90, 245);
  const pc1 = addDevice('pc', 'PC-PT', 180, 245);
  const pc2 = addDevice('pc', 'PC-PT', 240, 245);
  const pc3 = addDevice('pc', 'PC-PT', 330, 245);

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

  setBanner('2-Topshiriq shabloni yuklandi.');
  render();
}
