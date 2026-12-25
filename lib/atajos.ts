/** Botones de acceso rápido: cada uno deja un texto armado en la caja para que Arturo complete los datos. */
export type Atajo = { grupo: string; titulo: string; texto: string };

/** Lo que Arturo hace todos los días. Se muestran en la pantalla "Hoy" y al abrir el asistente. */
export const TAREAS = [
  { titulo: "💵 Registrar un pago", ayuda: "Con la foto del comprobante o contándome quién pagó", texto: "Registra este pago: el departamento [N°] pagó $[MONTO] el [FECHA]." },
  { titulo: "🧾 Cargar una boleta", ayuda: "Foto o PDF de un gasto del edificio", texto: "Carga esta boleta como gasto de [EDIFICIO]. (Adjunte la foto con el clip 📎)" },
  { titulo: "📢 Avisar a los residentes", ayuda: "Cortes, trabajos, reuniones", texto: "Prepara un aviso para los residentes de [EDIFICIO]: [QUÉ PASA, QUÉ DÍA Y A QUÉ HORA]." },
  { titulo: "🛠️ Anotar un reclamo", ayuda: "Y dejar lista la respuesta", texto: "Anota este reclamo del departamento [N°]: [QUÉ PASÓ]." },
  { titulo: "📱 Escribir un WhatsApp", ayuda: "A un residente o a un proveedor", texto: "Escríbele un WhatsApp a [NOMBRE] para [MOTIVO]." },
  { titulo: "🗓️ ¿Qué tengo pendiente?", ayuda: "Deudas, reclamos y mantenciones", texto: "¿Qué tengo pendiente esta semana en mis edificios y por dónde me conviene partir?" },
] as const;

export const ATAJOS: Atajo[] = [
  {
    grupo: "Comunicados",
    titulo: "Aviso a residentes",
    texto:
      "Redacta un aviso para los residentes del edificio sobre: [TEMA].\nFecha/hora: [FECHA]\nDetalles importantes: [DETALLES]\nQue sea breve, para pegar en el ascensor y enviar por WhatsApp.",
  },
  {
    grupo: "Comunicados",
    titulo: "Corte de agua / luz / gas",
    texto:
      "Redacta un aviso de corte de [AGUA/LUZ/GAS] por [MOTIVO: mantención, reparación…].\nDía: [FECHA], desde [HORA] hasta [HORA].\nRecomendaciones para los residentes incluidas.",
  },
  {
    grupo: "Comunicados",
    titulo: "Responder un reclamo",
    texto:
      "Un residente me envió este reclamo:\n\n[PEGAR EL MENSAJE AQUÍ]\n\nAyúdame a responderle de forma cordial y profesional. Lo que se va a hacer es: [ACCIÓN].",
  },
  {
    grupo: "Comunicados",
    titulo: "Cobranza a moroso",
    texto:
      "Redacta una carta de cobranza para el departamento [N°], que adeuda $[MONTO] de gastos comunes correspondientes a [MESES].\nEs el [primer/segundo/último] aviso. Indicar plazo de pago y formas de pago: [DATOS DE TRANSFERENCIA].",
  },
  {
    grupo: "Asambleas",
    titulo: "Convocatoria a asamblea",
    texto:
      "Redacta la citación a asamblea [ORDINARIA/EXTRAORDINARIA] de copropietarios.\nFecha y hora: [FECHA], primera y segunda citación.\nLugar o enlace: [LUGAR / ZOOM]\nTabla (temas): [TEMAS]\nIndica los quórums que exige la Ley 21.442 para estos temas.",
  },
  {
    grupo: "Asambleas",
    titulo: "Acta de asamblea",
    texto:
      "Con estas notas, redacta el acta formal de la asamblea:\n\nFecha: [FECHA]\nAsistentes / porcentaje de derechos representados: [DATOS]\nNotas de lo conversado y acuerdos:\n[PEGAR NOTAS]",
  },
  {
    grupo: "Asambleas",
    titulo: "Rendición de cuentas",
    texto:
      "Ayúdame a preparar la rendición de cuentas del período [PERÍODO] para presentar al comité/asamblea.\nIngresos: [DATOS]\nGastos principales: [DATOS]\nSaldo fondo de reserva: $[MONTO]",
  },
  {
    grupo: "Cuentas",
    titulo: "Comparar cotizaciones",
    texto:
      "Compara estas cotizaciones para [TRABAJO] y recomiéndame una:\n\n[PEGAR COTIZACIONES O ADJUNTAR PDFs]",
  },
  {
    grupo: "Cuentas",
    titulo: "Presupuesto anual",
    texto:
      "Ayúdame a armar el presupuesto anual de gastos comunes para un edificio de [N] departamentos.\nGastos fijos mensuales conocidos: [conserjería, aseo, luz, agua, ascensores, seguros…]\nQuiero una tabla mensual y el gasto común estimado por unidad.",
  },
  {
    grupo: "Consultas",
    titulo: "Consulta legal",
    texto: "Según la Ley 21.442 de Copropiedad, ¿[PREGUNTA]? Cita el artículo y la fuente.",
  },
  {
    grupo: "Consultas",
    titulo: "Plan de mantención",
    texto:
      "Arma un calendario anual de mantenciones preventivas para un edificio de [N] pisos con [ascensores, bombas de agua, grupo electrógeno, red húmeda/seca, calderas…]. Indica cuáles son obligatorias por normativa.",
  },
  {
    grupo: "Consultas",
    titulo: "Problema con personal",
    texto:
      "Tengo una situación con [el conserje / personal de aseo]: [DESCRIBIR].\n¿Cómo debería manejarlo y qué dice la normativa laboral?",
  },
];
