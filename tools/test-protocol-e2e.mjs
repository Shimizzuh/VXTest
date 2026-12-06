import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const localRuby = path.join(
  rootDir,
  '.tools',
  'ruby',
  'bin',
  process.platform === 'win32' ? 'ruby.exe' : 'ruby',
);
const rubyBin = fs.existsSync(localRuby) ? localRuby : 'ruby';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function isAlreadyOnline() {
  try {
    const res = await fetch('http://127.0.0.1:5001/health');
    if (!res.ok) return false;
    const json = await res.json();
    return Boolean(json.online);
  } catch {
    return false;
  }
}

async function main() {
  const { ClientPackets, decodeServerPacket, PacketAssembler, Chat, Dir, RegisterResult } =
    await import('../packages/protocol/dist/index.js');

  let serverProc = null;
  let bridgeProc = null;

  if (await isAlreadyOnline()) {
    console.log('1. Reusing live VXA-OS Server (:5000) & WS-Bridge (:5001)...');
  } else {
    console.log('1. Starting Ruby VXA-OS Server (:5000) & WS-Bridge (:5001)...');
    serverProc = spawn(rubyBin, ['Scripts/main.rb'], {
      cwd: path.join(rootDir, 'Server'),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    serverProc.stdout.on('data', (d) => process.stdout.write(`[RUBY] ${d}`));
    serverProc.stderr.on('data', (d) => process.stderr.write(`[RUBY-ERR] ${d}`));

    bridgeProc = spawn(process.execPath, ['dist/index.js'], {
      cwd: path.join(rootDir, 'apps', 'ws-bridge'),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    bridgeProc.stdout.on('data', (d) => process.stdout.write(`[BRIDGE] ${d}`));
    bridgeProc.stderr.on('data', (d) => process.stderr.write(`[BRIDGE-ERR] ${d}`));
  }

  try {
    let online = false;
    for (let i = 0; i < 30; i++) {
      try {
        const res = await fetch('http://127.0.0.1:5001/health');
        const json = await res.json();
        if (json.online) {
          online = true;
          console.log(`   -> /health OK: online=${json.online}, latency=${json.latencyMs}ms`);
          break;
        }
      } catch {}
      await sleep(300);
    }
    if (!online) throw new Error('WS-Bridge /health failed to report Ruby Server online');

    // Test 2: Account Creation (CREATE_ACCOUNT — server closes pre-auth socket after reply)
    const randSuffix = String(Math.floor(1000 + Math.random() * 8999));
    const newAccountUser = `e2e${randSuffix}`;
    console.log(`2. Testing CREATE_ACCOUNT (${newAccountUser})...`);
    {
      const regAssembler = new PacketAssembler();
      const regEvents = [];
      const regWs = new WebSocket('ws://127.0.0.1:5001');
      await new Promise((resolve, reject) => {
        regWs.once('open', resolve);
        regWs.once('error', reject);
      });
      regWs.on('message', (data) => {
        for (const pkt of regAssembler.push(new Uint8Array(data))) {
          regEvents.push(decodeServerPacket(pkt));
        }
      });
      regWs.send(
        ClientPackets.createAccount(newAccountUser, '123456', `${newAccountUser}@vxaos.dev`),
      );
      const start = Date.now();
      let regEv = null;
      while (Date.now() - start < 4000) {
        regEv = regEvents.find((e) => e.type === 'CREATE_ACCOUNT');
        if (regEv) break;
        await sleep(35);
      }
      regWs.close();
      if (!regEv || regEv.result !== RegisterResult.SUCCESSFUL) {
        throw new Error(`Expected CREATE_ACCOUNT SUCCESSFUL, got ${regEv?.result}`);
      }
      console.log(`   -> CREATE_ACCOUNT OK: user=${newAccountUser}`);
    }

    const events = [];
    const assembler = new PacketAssembler();
    const ws = new WebSocket('ws://127.0.0.1:5001');

    await new Promise((resolve, reject) => {
      ws.once('open', resolve);
      ws.once('error', reject);
    });

    ws.on('message', (data) => {
      const u8 = new Uint8Array(data);
      for (const pkt of assembler.push(u8)) {
        events.push(decodeServerPacket(pkt));
      }
    });

    const waitFor = async (predicate, label, timeoutMs = 4500) => {
      const start = Date.now();
      while (Date.now() - start < timeoutMs) {
        const idx = events.findIndex(predicate);
        if (idx >= 0) {
          const [ev] = events.splice(idx, 1);
          return ev;
        }
        await sleep(35);
      }
      throw new Error(
        `Timeout waiting for packet: ${label}. Received so far: ${events.map((e) => e.type).join(', ')}`,
      );
    };

    // Test 3: Login MD5 (admin / admin)
    console.log('3. Testing LOGIN MD5 (admin / admin)...');
    ws.send(ClientPackets.login('admin', 'admin'));
    const loginEv = await waitFor((e) => e.type === 'LOGIN' || e.type === 'FAIL_LOGIN', 'LOGIN');
    if (loginEv.type !== 'LOGIN') {
      throw new Error(`Expected LOGIN, got FAIL_LOGIN reason=${loginEv.reason}`);
    }
    console.log(
      `   -> LOGIN OK: group=${loginEv.group}, vipYear=${loginEv.vipTime.year}, actors=${loginEv.actors.map((a) => a.name).join(', ')}`,
    );

    // Test 4: Character Creation & Safe Removal on free slot (CREATE_ACTOR + REMOVE_ACTOR)
    const usedSlots = new Set(loginEv.actors.map((a) => a.slotId));
    const freeSlot = [0, 1, 2].find((s) => !usedSlots.has(s));
    if (freeSlot !== undefined) {
      const heroName = `Hero${randSuffix}`;
      console.log(`4. Testing CREATE_ACTOR & REMOVE_ACTOR on slot #${freeSlot} (${heroName})...`);
      ws.send(ClientPackets.createActor(freeSlot, heroName, 0, 1, 0, [2, 2, 2, 2, 1, 1, 0, 0]));
      const actorEv = await waitFor(
        (e) => e.type === 'ACTOR' || e.type === 'FAIL_CREATE_ACTOR',
        'ACTOR',
      );
      if (actorEv.type !== 'ACTOR') throw new Error('CREATE_ACTOR failed');
      console.log(`   -> CREATE_ACTOR OK: slot=${actorEv.actor.slotId}, name=${actorEv.actor.name}`);

      await sleep(550); // Respect VXA-OS 0.5s server antispam_time
      ws.send(ClientPackets.removeActor(freeSlot, 'admin'));
      const remEv = await waitFor((e) => e.type === 'REMOVE_ACTOR', 'REMOVE_ACTOR');
      console.log(`   -> REMOVE_ACTOR OK: cleaned up slot=${remEv.slotId}`);
    }

    // Test 5: Enter World (USE_ACTOR + MOTD)
    console.log('5. Testing USE_ACTOR (slot 0 -> Admin)...');
    ws.send(ClientPackets.useActor(0));
    const useActorEv = await waitFor((e) => e.type === 'USE_ACTOR', 'USE_ACTOR');
    console.log(
      `   -> USE_ACTOR OK: id=${useActorEv.data.playerId}, name=${useActorEv.data.name}, map=${useActorEv.data.mapId}(${useActorEv.data.x},${useActorEv.data.y}), hp=${useActorEv.data.hp}, gold=${useActorEv.data.gold}`,
    );

    const motdEv = await waitFor((e) => e.type === 'MOTD', 'MOTD');
    console.log(`   -> MOTD OK: "${motdEv.motd}"`);

    // Test 6: Authoritative Player Movement (PLAYER_MOVE)
    console.log('6. Testing PLAYER_MOVE...');
    ws.send(ClientPackets.playerMove(Dir.LEFT));
    const moveEv = await waitFor(
      (e) => e.type === 'PLAYER_MOVE' && e.playerId === useActorEv.data.playerId,
      'PLAYER_MOVE',
    );
    console.log(`   -> PLAYER_MOVE OK: pos=(${moveEv.x},${moveEv.y}), dir=${moveEv.direction}`);
    if (moveEv.x !== useActorEv.data.x || moveEv.y !== useActorEv.data.y) {
      ws.send(ClientPackets.playerMove(Dir.RIGHT));
      await waitFor(
        (e) => e.type === 'PLAYER_MOVE' && e.playerId === useActorEv.data.playerId,
        'PLAYER_MOVE restore',
      );
    }

    // Test 7: Map Chat (MAP_MSG) + Global Command (/who -> CHAT_MSG) + Social Windows + Logout
    console.log('7. Testing MAP_MSG, /who, OPEN_GUILD, OPEN_FRIENDS & LOGOUT...');
    ws.send(ClientPackets.chatMessage('Ola VXA-OS Moderno!', Chat.MAP));
    const mapMsgEv = await waitFor((e) => e.type === 'MAP_MSG', 'MAP_MSG');
    console.log(`   -> MAP_MSG OK: "${mapMsgEv.message}"`);

    await sleep(550); // Respect VXA-OS 0.5s chat antispam_time
    ws.send(ClientPackets.chatMessage('/who', Chat.GLOBAL));
    const whoEv = await waitFor((e) => e.type === 'CHAT_MSG', 'CHAT_MSG (/who)');
    console.log(`   -> /who OK: "${whoEv.message}"`);

    ws.send(ClientPackets.openGuild());
    const guildEv = await waitFor((e) => e.type === 'OPEN_GUILD', 'OPEN_GUILD');
    console.log(`   -> OPEN_GUILD OK: leader=${guildEv.leader}, members=${guildEv.members.join(', ')}`);

    ws.send(ClientPackets.openFriends());
    const friendsEv = await waitFor((e) => e.type === 'OPEN_FRIENDS', 'OPEN_FRIENDS');
    console.log(`   -> OPEN_FRIENDS OK: onlineFriends=[${friendsEv.onlineFriends.join(', ')}]`);

    ws.send(ClientPackets.logout());
    const logoutEv = await waitFor((e) => e.type === 'LOGOUT', 'LOGOUT');
    console.log(`   -> LOGOUT OK: returned actor=${logoutEv.actor.name}`);

    ws.close();
    console.log('=== ALL PROTOCOL & BRIDGE E2E TESTS PASSED 100%! ===');
  } finally {
    if (bridgeProc) {
      try {
        bridgeProc.kill();
      } catch {}
    }
    if (serverProc) {
      try {
        serverProc.kill();
      } catch {}
    }
  }
}

main().catch((err) => {
  console.error('E2E TEST FAILED:', err);
  process.exit(1);
});
