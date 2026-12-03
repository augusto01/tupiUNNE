export function generarMarcaDeAguaBase64(texto = "BORRADOR - SIN VALIDEZ OFICIAL") {
  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 600;
  const ctx = canvas.getContext("2d");

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((-32 * Math.PI) / 180);

  ctx.font = "bold 54px Arial, sans-serif";
  ctx.fillStyle = "rgba(180, 30, 30, 0.14)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(texto, 0, 0);
  ctx.restore();

  return canvas.toDataURL("image/png");
}