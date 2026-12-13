// Genera los iconos de la app a partir de un PNG cuadrado del logo.
//
//   swiftc -O tools/logo-redondo.swift -o /tmp/logo-redondo
//   /tmp/logo-redondo ~/Downloads/logo.png .
//
// Sale todo: favicon-64, icon-192, icon-512, apple-touch-icon (opaco, que
// iOS pinta de negro lo transparente), los dos maskable (dibujo al 80%,
// que es lo que sobrevive al recorte circular de Android) y la marca de
// la cabecera. Guardado aquí para poder rehacerlos sin reinventar los
// números: el aro, el aire y el centrado están calibrados.
import Foundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers

// Recorta el logo en redondo con un aro rojo. El centro NO es el del
// lienzo: es el del dibujo. El PNG que me pasaron trae márgenes blancos
// desiguales, así que centrar por el lienzo descuadraría la rueda.

let args = CommandLine.arguments
guard args.count >= 3 else { fputs("uso: redondo <origen.png> <destino-dir>\n", stderr); exit(1) }
let src = URL(fileURLWithPath: args[1])
let outDir = URL(fileURLWithPath: args[2])

guard let isrc = CGImageSourceCreateWithURL(src as CFURL, nil),
      let img = CGImageSourceCreateImageAtIndex(isrc, 0, nil) else {
    fputs("no puedo leer el origen\n", stderr); exit(1)
}

let W = img.width, H = img.height
// --- 1. Dónde está el dibujo de verdad (lo que no es blanco) ---
var buf = [UInt8](repeating: 0, count: W * H * 4)
let cs = CGColorSpaceCreateDeviceRGB()
buf.withUnsafeMutableBytes { raw in
    let ctx = CGContext(data: raw.baseAddress, width: W, height: H,
                        bitsPerComponent: 8, bytesPerRow: W * 4, space: cs,
                        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
    ctx.fill(CGRect(x: 0, y: 0, width: W, height: H))
    ctx.draw(img, in: CGRect(x: 0, y: 0, width: W, height: H))
}
var minX = W, minY = H, maxX = -1, maxY = -1
for y in 0..<H {
    for x in 0..<W {
        let i = (y * W + x) * 4
        // margen generoso: el antialias contra el blanco no cuenta como dibujo
        if Int(buf[i]) < 235 || Int(buf[i+1]) < 235 || Int(buf[i+2]) < 235 {
            if x < minX { minX = x }; if x > maxX { maxX = x }
            if y < minY { minY = y }; if y > maxY { maxY = y }
        }
    }
}
guard maxX > minX else { fputs("la imagen parece vacía\n", stderr); exit(1) }
let bw = Double(maxX - minX + 1), bh = Double(maxY - minY + 1)
let cx = Double(minX) + bw / 2, cy = Double(minY) + bh / 2
let rArte = max(bw, bh) / 2          // radio que abarca todo el dibujo
FileHandle.standardError.write("dibujo: \(Int(bw))x\(Int(bh)) centrado en (\(Int(cx)),\(Int(cy)))\n".data(using: .utf8)!)

let ROJO = (r: 0xDA / 255.0, g: 0x29 / 255.0, b: 0x1C / 255.0)

/// - size: lado del PNG
/// - fondoOpaco: true deja las esquinas en blanco (iOS pinta de negro lo transparente)
/// - escala: cuánto del lienzo ocupa el disco (1 = a sangre; .8 = zona segura del maskable)
/// - lienzoBlanco: rellena todo el lienzo de blanco antes (maskable)
func pinta(size: Int, fondoOpaco: Bool, escala: Double, lienzoBlanco: Bool, a nombre: String) {
    let S = Double(size)
    guard let ctx = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8,
                              bytesPerRow: 0, space: cs,
                              bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return }
    ctx.interpolationQuality = .high
    if fondoOpaco || lienzoBlanco {
        ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
        ctx.fill(CGRect(x: 0, y: 0, width: S, height: S))
    }
    let aro = max(2.0, S * 0.045 * escala)        // grosor del aro, proporcional
    let R = (S * escala) / 2 - aro / 2            // radio del disco, el aro por dentro
    let c = S / 2
    let disco = CGRect(x: c - R, y: c - R, width: R * 2, height: R * 2)

    // disco blanco bajo el dibujo: el logo nació sobre blanco y sus huecos
    // (las ventanas del tren, los radios de la bici) son blancos
    ctx.saveGState()
    ctx.addEllipse(in: disco); ctx.clip()
    ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
    ctx.fill(disco)
    // el dibujo, encajado dentro del disco con aire
    let destR = R * 0.84
    let k = destR / rArte
    let w = Double(W) * k, h = Double(H) * k
    ctx.draw(img, in: CGRect(x: c - cx * k, y: c - (Double(H) - cy) * k, width: w, height: h))
    ctx.restoreGState()

    // el aro, por dentro del borde para que no se coma el recorte
    ctx.setStrokeColor(CGColor(red: ROJO.r, green: ROJO.g, blue: ROJO.b, alpha: 1))
    ctx.setLineWidth(aro)
    ctx.strokeEllipse(in: disco)

    guard let out = ctx.makeImage() else { return }
    let url = outDir.appendingPathComponent(nombre)
    guard let dst = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil) else { return }
    CGImageDestinationAddImage(dst, out, nil)
    CGImageDestinationFinalize(dst)
    print("✓ \(nombre) \(size)x\(size)")
}

pinta(size: 512, fondoOpaco: false, escala: 1.0, lienzoBlanco: false, a: "icon-512.png")
pinta(size: 192, fondoOpaco: false, escala: 1.0, lienzoBlanco: false, a: "icon-192.png")
pinta(size: 64,  fondoOpaco: false, escala: 1.0, lienzoBlanco: false, a: "favicon-64.png")
pinta(size: 120, fondoOpaco: false, escala: 1.0, lienzoBlanco: false, a: "mark-somhi.png")
pinta(size: 180, fondoOpaco: true,  escala: 1.0, lienzoBlanco: false, a: "apple-touch-icon.png")
pinta(size: 512, fondoOpaco: false, escala: 0.8, lienzoBlanco: true,  a: "icon-maskable-512.png")
pinta(size: 192, fondoOpaco: false, escala: 0.8, lienzoBlanco: true,  a: "icon-maskable-192.png")
