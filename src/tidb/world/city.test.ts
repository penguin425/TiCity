/*
 * Copyright 2026 TiCity contributors.
 * Licensed under the Apache License, Version 2.0.
 */

import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createCollisionMap } from '../engine/collision'
import { createTiDBSimulation } from '../model'
import {
  COMPONENT_ANCHORS,
  GC_STORAGE_LAB_ORIGIN,
  LOCK_LAB_ORIGIN,
  PROTOCOL_LAB_ORIGIN,
  RAFT_LAB_ORIGIN,
  TIFLASH_MPP_LAB_ORIGIN,
  TICITY_LAYOUT,
  TIKV_ARCHITECTURE,
} from './layout'
import { createTiDBSceneGraph } from './city'

describe('TiCity scene graph', () => {
  it('builds one selectable peer per Region and TiKV store', () => {
    const city = createTiDBSceneGraph()
    const peers = city.registry.all().filter((component) => component.kind === 'region-peer')
    expect(peers).toHaveLength(TICITY_LAYOUT.regionCount * TICITY_LAYOUT.peersPerRegion)

    for (let region = 0; region < TICITY_LAYOUT.regionCount; region++) {
      const voters = peers.filter((peer) => peer.regionId === region)
      expect(voters).toHaveLength(3)
      expect(voters.filter((peer) => peer.peerRole === 'leader')).toHaveLength(1)
    }
    city.dispose()
  })

  it('draws Raft separately from SQL and control networks', () => {
    const city = createTiDBSceneGraph()
    const raft = city.root.getObjectByName('network:raft')
    const sql = city.root.getObjectByName('network:data')
    const control = city.root.getObjectByName('network:control')
    expect(raft?.userData.domain).toBe('raft')
    expect(sql?.userData.domain).toBe('sql')
    expect(control?.userData.domain).toBe('tso')

    const positions = (
      raft as THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>
    ).geometry.getAttribute('position')
    expect(positions.count / 2).toBe(TICITY_LAYOUT.regionCount * 3)
    city.dispose()
  })

  it('mounts the fixed Lock Lab on its focus stage and owns its lifecycle', () => {
    const city = createTiDBSceneGraph()
    const focus = new THREE.Vector3()

    expect(city.lockLab.object.parent).toBe(city.root)
    expect(city.lockLab.object.visible).toBe(false)
    expect(city.getAnchor('lock.lab', focus)).toBe(true)
    expect(focus.toArray()).toEqual([...LOCK_LAB_ORIGIN])

    city.setTheme('day')
    city.dispose()
    expect(city.lockLab.debug.disposed).toBe(true)
  })

  it('mounts the fixed Raft Lab on the shared focus stage and owns its lifecycle', () => {
    const city = createTiDBSceneGraph()
    const focus = new THREE.Vector3()

    expect(city.raftLab.object.parent).toBe(city.root)
    expect(city.raftLab.object.visible).toBe(false)
    expect(city.getAnchor('raft.lab', focus)).toBe(true)
    expect(focus.toArray()).toEqual([...RAFT_LAB_ORIGIN])
    expect(city.raftLab.object.userData.boundary).toContain(
      'PD only observes',
    )

    city.setTheme('day')
    city.dispose()
    expect(city.raftLab.debug.disposed).toBe(true)
  })

  it('mounts the fixed Protocol Lab on the shared focus stage and owns its lifecycle', () => {
    const city = createTiDBSceneGraph()
    const focus = new THREE.Vector3()

    expect(city.protocolLab.object.parent).toBe(city.root)
    expect(city.protocolLab.object.visible).toBe(false)
    expect(city.getAnchor('protocol.lab', focus)).toBe(true)
    expect(focus.toArray()).toEqual([...PROTOCOL_LAB_ORIGIN])
    expect(city.protocolLab.object.userData.boundary).toContain(
      'per-Region Raft quorum',
    )

    city.setTheme('day')
    city.dispose()
    expect(city.protocolLab.debug.disposed).toBe(true)
  })

  it('mounts the fixed GC/Storage Lab on the shared focus stage and owns its lifecycle', () => {
    const city = createTiDBSceneGraph()
    const focus = new THREE.Vector3()

    expect(city.gcStorageLab.object.parent).toBe(city.root)
    expect(city.gcStorageLab.object.visible).toBe(false)
    expect(city.getAnchor('gc.lab', focus)).toBe(true)
    expect(focus.toArray()).toEqual([...GC_STORAGE_LAB_ORIGIN])
    expect(city.gcStorageLab.object.userData.boundary).toContain(
      'physical compaction are distinct',
    )

    city.setTheme('day')
    city.dispose()
    expect(city.gcStorageLab.debug.disposed).toBe(true)
  })

  it('mounts the fixed TiFlash MPP Lab on the shared focus stage and owns its lifecycle', () => {
    const city = createTiDBSceneGraph()
    const focus = new THREE.Vector3()

    expect(city.tiflashMppLab.object.parent).toBe(city.root)
    expect(city.tiflashMppLab.object.visible).toBe(false)
    expect(city.getAnchor('tiflash.lab', focus)).toBe(true)
    expect(focus.toArray()).toEqual([...TIFLASH_MPP_LAB_ORIGIN])
    expect(city.tiflashMppLab.object.userData.boundary).toContain(
      'learners are non-voters',
    )

    city.setTheme('day')
    city.dispose()
    expect(city.tiflashMppLab.debug.disposed).toBe(true)
  })

  it('keeps PD out of every data-network segment', () => {
    const city = createTiDBSceneGraph()
    const data = city.networks.find((network) => network.domain === 'sql')
    expect(data).toBeDefined()
    expect(data?.componentIds.some((id) => id.startsWith('pd.'))).toBe(false)
    city.dispose()
  })

  it('dims static networks for a foreground trace and restores themed opacity', () => {
    const city = createTiDBSceneGraph()
    const { dataLine, controlLine, htapLine, raft } = city.materials

    expect(dataLine.opacity).toBeCloseTo(0.74)
    expect(controlLine.opacity).toBeCloseTo(0.68)
    expect(htapLine.opacity).toBeCloseTo(0.7)
    expect(raft.opacity).toBeCloseTo(0.34)

    city.setNetworkEmphasis(true)
    expect(dataLine.opacity).toBeLessThan(0.12)
    expect(controlLine.opacity).toBeLessThan(0.12)
    expect(htapLine.opacity).toBeLessThan(0.12)
    expect(raft.opacity).toBeLessThan(0.08)

    city.setTheme('day')
    expect(dataLine.opacity).toBeLessThan(0.12)
    expect(controlLine.opacity).toBeLessThan(0.12)
    expect(htapLine.opacity).toBeLessThan(0.12)
    expect(raft.opacity).toBeLessThan(0.08)

    city.setNetworkEmphasis(false)
    expect(dataLine.opacity).toBeCloseTo(0.74)
    expect(controlLine.opacity).toBeCloseTo(0.68)
    expect(htapLine.opacity).toBeCloseTo(0.7)
    expect(raft.opacity).toBeCloseTo(0.48)

    city.setTheme('night')
    expect(raft.opacity).toBeCloseTo(0.34)
    city.dispose()
  })

  it('resolves a peer by its InstancedMesh instance id', () => {
    const city = createTiDBSceneGraph()
    const peer = city.registry.get('region.17.peer.2')
    expect(peer?.instanceId).toBeTypeOf('number')
    expect(city.registry.resolve(peer?.object ?? null, peer?.instanceId)).toBe(peer)
    city.dispose()
  })

  it('blocks walk movement through every TiKV store deck', () => {
    const city = createTiDBSceneGraph()
    const collision = createCollisionMap(city.colliders)

    for (let store = 0; store < TICITY_LAYOUT.tikvCount; store++) {
      const id = `tikv.${store}` as 'tikv.0' | 'tikv.1' | 'tikv.2'
      const anchor = COMPONENT_ANCHORS[id]
      const collider = city.colliders.find((candidate) => candidate.id === id)

      expect(collider).toMatchObject({
        minX: anchor[0] - 50,
        maxX: anchor[0] + 50,
        minZ: anchor[2] - 50,
        maxZ: anchor[2] + 50,
      })
      expect(collision.contains(anchor[0], anchor[2], 0.58)).toBe(true)
    }

    city.dispose()
  })

  it('blocks walk movement through the central PD control hub', () => {
    const city = createTiDBSceneGraph()
    const collision = createCollisionMap(city.colliders)
    const anchor = COMPONENT_ANCHORS['pd.control']
    const collider = city.colliders.find((candidate) => candidate.id === 'pd.control')

    expect(collider).toMatchObject({
      minX: 202,
      maxX: 262,
      minZ: -132,
      maxZ: -72,
    })
    expect(collision.contains(anchor[0], anchor[2], 0.58)).toBe(true)

    city.dispose()
  })

  it('blocks the raised entry and service stairs while keeping adjacent walks open', () => {
    const city = createTiDBSceneGraph()
    const collision = createCollisionMap(city.colliders)
    expect(collision.contains(230, 180.5, 0.58)).toBe(true)
    expect(collision.contains(219, 180.5, 0.58)).toBe(false)
    for (let store = 0; store < TICITY_LAYOUT.tikvCount; store++) {
      const anchor = COMPONENT_ANCHORS[`tikv.${store}` as 'tikv.0' | 'tikv.1' | 'tikv.2']
      expect(collision.contains(anchor[0] + 53.1, anchor[2], 0.58)).toBe(true)
      expect(collision.contains(anchor[0] + 60, anchor[2], 0.58)).toBe(false)
    }
    city.dispose()
  })

  it('selects each store through its lower service machinery while leaving rack roofs reachable', () => {
    const city = createTiDBSceneGraph()
    city.root.updateMatrixWorld(true)
    const ray = new THREE.Raycaster()

    for (let store = 0; store < TICITY_LAYOUT.tikvCount; store++) {
      const anchor = COMPONENT_ANCHORS[`tikv.${store}` as 'tikv.0' | 'tikv.1' | 'tikv.2']
      ray.set(new THREE.Vector3(anchor[0] - 30, 8.6, anchor[2] + 70), new THREE.Vector3(0, 0, -1))
      const serviceHit = ray.intersectObjects([...city.registry.roots()], true)[0]
      expect(serviceHit).toBeDefined()
      expect(city.registry.resolve(serviceHit.object, serviceHit.instanceId)?.id).toBe(`tikv.${store}`)

      const peer = city.registry.get(`region.0.peer.${store}`)!
      ray.set(new THREE.Vector3(peer.anchor.x, 60, peer.anchor.z), new THREE.Vector3(0, -1, 0))
      const roofHit = ray.intersectObjects([...city.registry.roots()], true)[0]
      expect(roofHit).toBeDefined()
      expect(city.registry.resolve(roofHit.object, roofHit.instanceId)?.id).toBe(peer.id)
    }

    city.dispose()
  })

  it('keeps decorative detail inside the scene-graph rendering budget', () => {
    const city = createTiDBSceneGraph()
    const geometries = new Set<THREE.BufferGeometry>()
    const materials = new Set<THREE.Material>()
    let drawables = 0
    let instancedMeshes = 0
    let instances = 0
    let shadowCasters = 0

    city.root.traverse((object) => {
      const drawable = object as THREE.Object3D & {
        geometry?: THREE.BufferGeometry
        material?: THREE.Material | THREE.Material[]
      }
      if (drawable.geometry && drawable.material) {
        drawables += 1
        geometries.add(drawable.geometry)
        const boundMaterials = Array.isArray(drawable.material)
          ? drawable.material
          : [drawable.material]
        for (const material of boundMaterials) materials.add(material)
      }
      if (object instanceof THREE.InstancedMesh) {
        instancedMeshes += 1
        instances += object.count
      }
      if (object.castShadow) shadowCasters += 1
    })

    // These are ceilings rather than golden counts: visual polish has room to
    // evolve, while an accidental mesh-per-window or shadow-per-detail change
    // still fails clearly.
    /*
     * Detailed labs share one mutually exclusive cutaway stage and use fixed
     * capacity meshes rather than allocating per Region, event, or frame.
     */
    /*
     * Model-7 adds one bounded ten-draw-call TiFlash Lab. Its six exchange
     * rails and packet slots remain instanced rather than allocating per event.
     */
    expect(drawables).toBeLessThanOrEqual(270)
    expect(geometries.size).toBeLessThanOrEqual(225)
    // Instanced status marks and authored facade/environment surfaces use a
    // few additional materials; drawable and shadow budgets remain fixed.
    expect(materials.size).toBeLessThanOrEqual(72)
    expect(shadowCasters).toBeLessThanOrEqual(55)
    expect(instancedMeshes).toBeGreaterThanOrEqual(30)
    expect(instances).toBeGreaterThanOrEqual(1_000)
    city.dispose()
  })

  it('updates only changed racks and refreshes shadows only when their height changes', () => {
    const invalidate = vi.fn()
    const city = createTiDBSceneGraph(invalidate)
    const simulation = createTiDBSimulation()
    simulation.setControl('qps', 0)
    const bodies = city.root.getObjectByName('tikv:region-peers') as THREE.InstancedMesh
    const write = vi.spyOn(bodies, 'setMatrixAt')
    const version = bodies.instanceMatrix.version
    try {
      for (let i = 0; i < 60; i++) {
        simulation.update(1 / 60)
        city.updateState(simulation.state)
      }
      expect(simulation.state.tick).toBe(30)
      const region = simulation.state.regions[0]
      region.hotScore = 0.01
      region.peers[0].healthy = false
      region.leaderStoreId = 'tikv-2'
      city.updateState(simulation.state)
      expect(city.registry.get('region.0.peer.0')?.domain).toBe('fault')
      expect(city.registry.get('region.0.peer.1')?.peerRole).toBe('leader')
      expect(bodies.instanceMatrix.version).toBe(version)
      expect(write).not.toHaveBeenCalled()
      expect(invalidate).not.toHaveBeenCalled()

      region.hotScore = 100
      city.updateState(simulation.state)
      city.setTheme('day')
      city.updateState(simulation.state)
      expect(write).toHaveBeenCalledTimes(3)
      expect(bodies.instanceMatrix.version).toBe(version + 1)
      expect(invalidate).toHaveBeenCalledTimes(1)
      expect(region.hotScore).toBe(100)
      expect(city.registry.get('region.0.peer.0')?.domain).toBe('fault')
    } finally {
      write.mockRestore()
      city.dispose()
    }
  })

  it('projects leader election and hotspot state without losing it on theme change', () => {
    const city = createTiDBSceneGraph()
    const simulation = createTiDBSimulation({ seed: 7 })
    simulation.state.regions[0].leaderStoreId = 'tikv-2'
    simulation.state.regions[0].hotScore = 100
    city.updateState(simulation.state)

    expect(city.registry.get('region.0.peer.1')?.peerRole).toBe('leader')
    expect(city.registry.get('region.0.peer.0')?.peerRole).toBe('follower')
    const peer = city.registry.get('region.0.peer.1')!
    const matrix = new THREE.Matrix4()
    const peerMesh = peer.object as THREE.InstancedMesh
    peerMesh.getMatrixAt(peer.instanceId!, matrix)
    const scale = new THREE.Vector3()
    scale.setFromMatrixScale(matrix)
    expect(scale.y).toBeCloseTo(2)

    city.setTheme('day')
    expect(city.registry.get('region.0.peer.1')?.peerRole).toBe('leader')
    city.dispose()
  })

  it('projects stable Region ids after a logical split changes array order', () => {
    const city = createTiDBSceneGraph()
    const simulation = createTiDBSimulation()
    simulation.runScenario('hotspot-split')
    const visible = simulation.state.regions.find((region) => region.id === 35)!
    visible.leaderStoreId = 'tikv-3'
    for (const peer of visible.peers) {
      peer.raftRole = peer.storeId === 'tikv-3' ? 'leader' : 'follower'
    }

    city.updateState(simulation.state)

    expect(city.registry.get('region.35.peer.2')?.peerRole).toBe('leader')
    expect(city.registry.get('region.35.peer.0')?.peerRole).toBe('follower')
    city.dispose()
  })

  it('keeps heated racks and their status strips above the deck with matching selection anchors', () => {
    const city = createTiDBSceneGraph()
    const simulation = createTiDBSimulation()
    const component = city.registry.get('region.0.peer.0')!
    const bodies = component.object as THREE.InstancedMesh
    const lights = city.root.getObjectByName('tikv:peer-status-lights') as THREE.InstancedMesh
    const matrix = new THREE.Matrix4()
    const position = new THREE.Vector3()
    const scale = new THREE.Vector3()
    const anchor = new THREE.Vector3()

    for (const heat of [0, 100, 0]) {
      simulation.state.regions[0].hotScore = heat
      city.updateState(simulation.state)
      bodies.getMatrixAt(component.instanceId!, matrix)
      position.setFromMatrixPosition(matrix)
      scale.setFromMatrixScale(matrix)
      expect(position.y - TIKV_ARCHITECTURE.peerHeight / 2 * scale.y)
        .toBeCloseTo(TIKV_ARCHITECTURE.peerFootY)
      expect(TIKV_ARCHITECTURE.peerFootY).toBeGreaterThan(TIKV_ARCHITECTURE.deckTop)
      city.getAnchor(component.id, anchor)
      expect(anchor.y).toBeCloseTo(position.y)
      for (let strip = 0; strip < 4; strip++) {
        lights.getMatrixAt(component.instanceId! * 4 + strip, matrix)
        expect(new THREE.Vector3().setFromMatrixPosition(matrix).y)
          .toBeGreaterThan(TIKV_ARCHITECTURE.deckTop)
      }
    }
    city.dispose()
  })

  it('projects leader triangles and fault crosses independently of colour', () => {
    const city = createTiDBSceneGraph()
    const simulation = createTiDBSimulation()
    const leader = city.registry.get('region.0.peer.0')!
    const follower = city.registry.get('region.0.peer.1')!
    const leaders = city.root.getObjectByName('tikv:peer-leader-marks') as THREE.InstancedMesh
    const faults = city.root.getObjectByName('tikv:peer-fault-marks') as THREE.InstancedMesh
    const matrix = new THREE.Matrix4()
    const scale = new THREE.Vector3()
    leaders.getMatrixAt(leader.instanceId!, matrix)
    expect(scale.setFromMatrixScale(matrix).y).toBe(1)
    leaders.getMatrixAt(follower.instanceId!, matrix)
    expect(scale.setFromMatrixScale(matrix).y).toBe(0)

    simulation.state.regions[0].peers[0].healthy = false
    city.updateState(simulation.state)
    leaders.getMatrixAt(leader.instanceId!, matrix)
    expect(scale.setFromMatrixScale(matrix).y).toBe(0)
    faults.getMatrixAt(leader.instanceId! * 2, matrix)
    expect(scale.setFromMatrixScale(matrix).y).toBeGreaterThan(0)
    faults.getMatrixAt(follower.instanceId! * 2, matrix)
    expect(scale.setFromMatrixScale(matrix).y).toBe(0)
    city.dispose()
  })
})
