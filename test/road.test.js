import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { wetRoad } from '../src/road.js'

test('wet reflections render with the current camera on every frame and skip dry roads', () => {
  const ground = new T.Object3D(),
    marker = new T.Object3D()
  const scene = new T.Scene(),
    dome = new T.Object3D(),
    chassis = new T.Object3D()
  const material = new T.MeshLambertMaterial()
  const road = wetRoad({ ground: [ground], roadMaterial: material })
  const camera = new T.PerspectiveCamera(66, 16 / 9, 0.09, 790)
  const frames = []
  let target
  const renderer = {
    shadowMap: { autoUpdate: true },
    setRenderTarget(next) {
      target = next
    },
    render(_scene, view) {
      assert.equal(target.width, 1024)
      assert.equal(target.height, 576)
      assert.equal(ground.visible, false)
      assert.equal(marker.visible, false)
      frames.push(view.position.clone())
    },
  }
  const weather = { wet: 0, rain: 0.7, elapsed: 1, day: 0 }
  camera.position.set(0, 3, 0)
  road.render(renderer, scene, camera, dome, weather, [marker], chassis)
  assert.equal(frames.length, 0)
  weather.wet = 0.8
  for (let i = 0; i < 6; i++) {
    camera.position.x = i * 0.2
    camera.lookAt(camera.position.x, 2, -20)
    weather.elapsed += 1 / 60
    road.render(renderer, scene, camera, dome, weather, [marker], chassis)
    assert.equal(ground.visible, true)
    assert.equal(marker.visible, true)
    assert.equal(target, null)
    assert.equal(renderer.shadowMap.autoUpdate, true)
  }
  assert.equal(frames.length, 6)
  for (const [i, pos] of frames.entries()) assert(Math.abs(pos.x - i * 0.2) < 0.000001)
})
