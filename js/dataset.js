// js/dataset.js — hardcoded fallback dataset (works offline and on GitHub Pages)
// Updated with multi-floor support and vertical connections

window.MAP_DATASET = {
  "meta": {
    "app": "waypoint-ar",
    "version": 1,
    "note": "Multi-floor sample dataset — replace with your own data via Admin"
  },
  "floors": [
    {
      "id": "floor_F0",
      "name": "Ground Floor",
      "imageData": "sample-data/sample-floor.svg",
      "widthPx": 900,
      "heightPx": 600,
      "pxPerMeter": 30,
      "northOffsetDeg": 0,
      "createdAt": 0
    },
    {
      "id": "floor_F1",
      "name": "First Floor",
      "imageData": "sample-data/sample-floor.svg",
      "widthPx": 900,
      "heightPx": 600,
      "pxPerMeter": 30,
      "northOffsetDeg": 0,
      "createdAt": 0
    }
  ],
  "nodes": [
    { "id": "j1_F0", "floorId": "floor_F0", "x": 120, "y": 300, "label": "Corridor A", "type": "junction" },
    { "id": "j2_F0", "floorId": "floor_F0", "x": 340, "y": 300, "label": "Corridor B", "type": "junction" },
    { "id": "j3_F0", "floorId": "floor_F0", "x": 560, "y": 300, "label": "Corridor C", "type": "junction" },
    { "id": "j4_F0", "floorId": "floor_F0", "x": 780, "y": 300, "label": "Corridor D", "type": "junction" },
    { "id": "room101", "floorId": "floor_F0", "x": 120, "y": 145, "label": "Room 101", "type": "room" },
    { "id": "room102", "floorId": "floor_F0", "x": 340, "y": 145, "label": "Room 102", "type": "room" },
    { "id": "lab103", "floorId": "floor_F0", "x": 560, "y": 145, "label": "Lab 103", "type": "room" },
    { "id": "stair_F0", "floorId": "floor_F0", "x": 780, "y": 145, "label": "Stairs", "type": "stairs" },
    { "id": "room201", "floorId": "floor_F0", "x": 120, "y": 455, "label": "Room 201", "type": "room" },
    { "id": "faculty", "floorId": "floor_F0", "x": 340, "y": 455, "label": "Faculty Room", "type": "room" },
    { "id": "library", "floorId": "floor_F0", "x": 560, "y": 455, "label": "Library", "type": "room" },
    { "id": "entrance", "floorId": "floor_F0", "x": 780, "y": 455, "label": "Main Entrance", "type": "entrance" },
    { "id": "j1_F1", "floorId": "floor_F1", "x": 120, "y": 300, "label": "Corridor A", "type": "junction" },
    { "id": "j2_F1", "floorId": "floor_F1", "x": 340, "y": 300, "label": "Corridor B", "type": "junction" },
    { "id": "j3_F1", "floorId": "floor_F1", "x": 560, "y": 300, "label": "Corridor C", "type": "junction" },
    { "id": "j4_F1", "floorId": "floor_F1", "x": 780, "y": 300, "label": "Corridor D", "type": "junction" },
    { "id": "room301", "floorId": "floor_F1", "x": 120, "y": 145, "label": "Room 301", "type": "room" },
    { "id": "room302", "floorId": "floor_F1", "x": 340, "y": 455, "label": "Room 302", "type": "room" },
    { "id": "lab303", "floorId": "floor_F1", "x": 560, "y": 145, "label": "Lab 303", "type": "room" },
    { "id": "stair_F1", "floorId": "floor_F1", "x": 780, "y": 145, "label": "Stairs", "type": "stairs" },
    { "id": "room311", "floorId": "floor_F1", "x": 120, "y": 455, "label": "Room 311", "type": "room" },
    { "id": "office", "floorId": "floor_F1", "x": 340, "y": 455, "label": "Office", "type": "room" },
    { "id": "exam_room", "floorId": "floor_F1", "x": 560, "y": 455, "label": "Exam Room", "type": "room" },
    { "id": "balcony", "floorId": "floor_F1", "x": 780, "y": 455, "label": "Balcony", "type": "entrance" }
  ],
  "edges": [
    { "id": "e1", "floorId": "floor_F0", "aId": "j1_F0", "bId": "j2_F0", "distanceM": 7.33 },
    { "id": "e2", "floorId": "floor_F0", "aId": "j2_F0", "bId": "j3_F0", "distanceM": 7.33 },
    { "id": "e3", "floorId": "floor_F0", "aId": "j3_F0", "bId": "j4_F0", "distanceM": 7.33 },
    { "id": "e4", "floorId": "floor_F0", "aId": "j1_F0", "bId": "room101", "distanceM": 5.17 },
    { "id": "e5", "floorId": "floor_F0", "aId": "j2_F0", "bId": "room102", "distanceM": 5.17 },
    { "id": "e6", "floorId": "floor_F0", "aId": "j3_F0", "bId": "lab103", "distanceM": 5.17 },
    { "id": "e7", "floorId": "floor_F0", "aId": "j4_F0", "bId": "stair_F0", "distanceM": 5.17 },
    { "id": "e8", "floorId": "floor_F0", "aId": "j1_F0", "bId": "room201", "distanceM": 5.17 },
    { "id": "e9", "floorId": "floor_F0", "aId": "j2_F0", "bId": "faculty", "distanceM": 5.17 },
    { "id": "e10", "floorId": "floor_F0", "aId": "j3_F0", "bId": "library", "distanceM": 5.17 },
    { "id": "e11", "floorId": "floor_F0", "aId": "j4_F0", "bId": "entrance", "distanceM": 5.17 },
    { "id": "e12", "floorId": "floor_F1", "aId": "j1_F1", "bId": "j2_F1", "distanceM": 7.33 },
    { "id": "e13", "floorId": "floor_F1", "aId": "j2_F1", "bId": "j3_F1", "distanceM": 7.33 },
    { "id": "e14", "floorId": "floor_F1", "aId": "j3_F1", "bId": "j4_F1", "distanceM": 7.33 },
    { "id": "e15", "floorId": "floor_F1", "aId": "j1_F1", "bId": "room301", "distanceM": 5.17 },
    { "id": "e16", "floorId": "floor_F1", "aId": "j2_F1", "bId": "room302", "distanceM": 5.17 },
    { "id": "e17", "floorId": "floor_F1", "aId": "j3_F1", "bId": "lab303", "distanceM": 5.17 },
    { "id": "e18", "floorId": "floor_F1", "aId": "j4_F1", "bId": "stair_F1", "distanceM": 5.17 },
    { "id": "e19", "floorId": "floor_F1", "aId": "j1_F1", "bId": "room311", "distanceM": 5.17 },
    { "id": "e20", "floorId": "floor_F1", "aId": "j2_F1", "bId": "office", "distanceM": 5.17 },
    { "id": "e21", "floorId": "floor_F1", "aId": "j3_F1", "bId": "exam_room", "distanceM": 5.17 },
    { "id": "e22", "floorId": "floor_F1", "aId": "j4_F1", "bId": "balcony", "distanceM": 5.17 }
  ],
  "vertical_connections": [
    {
      "connection_type": "stairs",
      "floor_from": "floor_F0",
      "floor_to": "floor_F1",
      "x": 780,
      "y": 145,
      "source_id": "stair_F0",
      "target_id": "stair_F1"
    }
  ]
};
console.log("Backup dataset script loaded successfully.");
console.log(`Loaded ${MAP_DATASET.floors.length} floors, ${MAP_DATASET.nodes.length} nodes, ${MAP_DATASET.edges.length} edges`);