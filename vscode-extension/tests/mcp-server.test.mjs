import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverPath = path.resolve(__dirname, '../mcp-server.mjs');

function startClient(env) {
  const proc = spawn(process.execPath, [serverPath], {
    env: { ...process.env, ...env },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const rl = readline.createInterface({ input: proc.stdout });
  const pending = new Map();
  rl.on('line', (line) => {
    const msg = JSON.parse(line);
    const resolve = pending.get(msg.id);
    if (resolve) {
      pending.delete(msg.id);
      resolve(msg);
    }
  });
  const send = (payload) =>
    new Promise((resolve) => {
      pending.set(payload.id, resolve);
      proc.stdin.write(`${JSON.stringify(payload)}\n`);
    });
  const close = () =>
    new Promise((resolve) => {
      proc.once('exit', resolve);
      proc.kill();
    });
  return { send, close };
}

test('local stdio MCP server manages .moonbloc.json with zero-gap packing and preview image', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'moonbloc-ext-'));
  const client = startClient({
    MOONBLOC_WORKSPACE: tmpDir,
    MOONBLOC_PROJECT_FILE: 'demo.moonbloc.json',
  });
  try {
    const init = await client.send({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-03-26' },
    });
    assert.equal(init.result.protocolVersion, '2025-03-26');

    const tools = await client.send({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    const toolNames = new Set(tools.result.tools.map((t) => t.name));
    for (const required of [
      'get_preview_image', 'request_preview_capture', 'list_enums',
      'delete_scene', 'update_character', 'delete_character',
      'update_action_clip', 'delete_action_clip',
      'update_camera_shot', 'delete_camera_shot',
      'update_subtitle', 'delete_subtitle',
      'update_vfx_clip', 'delete_vfx_clip',
      'add_audio_clip', 'update_audio_clip', 'delete_audio_clip',
      'add_scene_object', 'update_scene_object', 'delete_scene_object',
    ]) {
      assert.ok(toolNames.has(required), `Missing tool: ${required}`);
    }

    await client.send({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'create_project', arguments: { title: 'Test VS Code', format: '9:16' } },
    });

    const sc = await client.send({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'add_scene', arguments: { name: 'Scène 2', scenePreset: 'concert', duration: 4 } },
    });
    const scene2Id = sc.result.structuredContent.scene.id;
    assert.equal(sc.result.structuredContent.scene.start, 6);
    assert.equal(sc.result.structuredContent.scene.end, 10);

    const ch = await client.send({
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: 'add_character', arguments: { name: 'Grace', hairStyle: 'braids', hat: 'cap' } },
    });
    const charId = ch.result.structuredContent.character.id;
    assert.equal(ch.result.structuredContent.character.hairStyle, 'braids');

    const chUpd = await client.send({
      jsonrpc: '2.0',
      id: 51,
      method: 'tools/call',
      params: { name: 'update_character', arguments: { characterId: charId, shirtColor: '#ec4899', sceneId: scene2Id, x: 2.2 } },
    });
    assert.equal(chUpd.result.structuredContent.character.shirtColor, '#ec4899');

    const s1 = await client.send({
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: { name: 'add_camera_shot', arguments: { sceneId: scene2Id, type: 'wide', duration: 1.5 } },
    });
    const s2 = await client.send({
      jsonrpc: '2.0',
      id: 7,
      method: 'tools/call',
      params: {
        name: 'add_camera_shot',
        arguments: {
          sceneId: scene2Id,
          type: 'extreme_closeup',
          duration: 1.2,
          targetCharId: charId,
        },
      },
    });
    assert.equal(s2.result.structuredContent.shot.start, 1.5);
    assert.equal(s2.result.structuredContent.shot.fov, 33);

    const rep = await client.send({
      jsonrpc: '2.0',
      id: 8,
      method: 'tools/call',
      params: { name: 'replace_camera_shot', arguments: { shotId: s1.result.structuredContent.shot.id, type: 'closeup' } },
    });
    assert.equal(rep.result.structuredContent.shot.type, 'closeup');
    assert.equal(rep.result.structuredContent.shot.end, 1.5);

    // Audio SFX clip CRUD
    const aud = await client.send({
      jsonrpc: '2.0',
      id: 60,
      method: 'tools/call',
      params: { name: 'add_audio_clip', arguments: { kind: 'sfx', sfxId: 'applaudissements', sceneId: scene2Id, start: 0.2, duration: 1.8 } },
    });
    const audId = aud.result.structuredContent.audioClip.id;
    assert.equal(aud.result.structuredContent.audioClip.sfxId, 'applaudissements');

    const audUpd = await client.send({
      jsonrpc: '2.0',
      id: 61,
      method: 'tools/call',
      params: { name: 'update_audio_clip', arguments: { audioId: audId, volume: 0.6 } },
    });
    assert.equal(audUpd.result.structuredContent.audioClip.volume, 0.6);

    const audDel = await client.send({
      jsonrpc: '2.0',
      id: 62,
      method: 'tools/call',
      params: { name: 'delete_audio_clip', arguments: { audioId: audId } },
    });
    assert.equal(audDel.result.structuredContent.audioCount, 0);

    // Subtitle & VFX CRUD
    const sub = await client.send({
      jsonrpc: '2.0',
      id: 70,
      method: 'tools/call',
      params: { name: 'add_subtitle', arguments: { sceneId: scene2Id, text: 'Bonjour !', duration: 2 } },
    });
    const subDel = await client.send({
      jsonrpc: '2.0',
      id: 71,
      method: 'tools/call',
      params: { name: 'delete_subtitle', arguments: { subtitleId: sub.result.structuredContent.subtitle.id } },
    });
    assert.equal(subDel.result.structuredContent.subtitleCount, 0);

    // Object CRUD
    const obj = await client.send({
      jsonrpc: '2.0',
      id: 75,
      method: 'tools/call',
      params: { name: 'add_scene_object', arguments: { sceneId: scene2Id, type: 'tree', x: 3, z: -2 } },
    });
    const objDel = await client.send({
      jsonrpc: '2.0',
      id: 76,
      method: 'tools/call',
      params: { name: 'delete_scene_object', arguments: { objectId: obj.result.structuredContent.object.id } },
    });
    assert.equal(objDel.result.structuredContent.objectCount, 0);

    // Individual shot & character & scene deletes
    const shotDel = await client.send({
      jsonrpc: '2.0',
      id: 77,
      method: 'tools/call',
      params: { name: 'delete_camera_shot', arguments: { shotId: s2.result.structuredContent.shot.id } },
    });
    assert.equal(shotDel.result.structuredContent.remainingInScene, 1);

    const charDel = await client.send({
      jsonrpc: '2.0',
      id: 78,
      method: 'tools/call',
      params: { name: 'delete_character', arguments: { characterId: charId } },
    });
    assert.equal(charDel.result.structuredContent.characterCount, 0);

    const scDel = await client.send({
      jsonrpc: '2.0',
      id: 79,
      method: 'tools/call',
      params: { name: 'delete_scene', arguments: { sceneId: scene2Id } },
    });
    assert.equal(scDel.result.structuredContent.sceneCount, 1);

    // Request preview capture & list enums
    const enumsRes = await client.send({ jsonrpc: '2.0', id: 80, method: 'tools/call', params: { name: 'list_enums', arguments: {} } });
    assert.ok(enumsRes.result.structuredContent.sfxIds.includes('klaxon'));

    const capReq = await client.send({
      jsonrpc: '2.0',
      id: 81,
      method: 'tools/call',
      params: { name: 'request_preview_capture', arguments: { time: 2.5 } },
    });
    assert.equal(capReq.result.structuredContent.time, 2.5);
    assert.ok(fs.existsSync(path.join(tmpDir, '.moonbloc-capture-request.json')));

    // Save a tiny 1x1 PNG preview and verify MCP returns it as an image block
    const tinyPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64'
    );
    fs.writeFileSync(path.join(tmpDir, '.moonbloc-preview.png'), tinyPng);
    const imgRes = await client.send({
      jsonrpc: '2.0',
      id: 9,
      method: 'tools/call',
      params: { name: 'get_preview_image', arguments: {} },
    });
    const imgBlock = imgRes.result.content.find((c) => c.type === 'image');
    assert.ok(imgBlock);
    assert.equal(imgBlock.mimeType, 'image/png');
    assert.ok(fs.existsSync(path.join(tmpDir, 'demo.moonbloc.json')));
  } finally {
    await client.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('local stdio MCP server rejects project paths outside the workspace', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'moonbloc-ext-sec-'));
  const client = startClient({
    MOONBLOC_WORKSPACE: tmpDir,
    MOONBLOC_PROJECT_FILE: '../escape.moonbloc.json',
  });
  try {
    const res = await client.send({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: 'get_project', arguments: {} },
    });
    assert.equal(res.result.isError, true);
  } finally {
    await client.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
