// swift-tools-version:5.9

import PackageDescription

let package = Package(
  name: "tauri-plugin-voice",
  platforms: [
    .iOS(.v15)
  ],
  products: [
    .library(
      name: "tauri-plugin-voice",
      type: .static,
      targets: ["tauri-plugin-voice"])
  ],
  dependencies: [
    .package(name: "Tauri", path: "../.tauri/tauri-api")
  ],
  targets: [
    .target(
      name: "tauri-plugin-voice",
      dependencies: [
        .byName(name: "Tauri")
      ],
      path: "Sources")
  ]
)
