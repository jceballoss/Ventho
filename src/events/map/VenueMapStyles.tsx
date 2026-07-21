/** Estilos compartidos para marcadores del mapa de eventos. */
export function VenueMapStyles() {
  return (
    <style>{`
      .venue-icon-wrap { background: transparent; border: 0; }
      .venue-stand {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        cursor: pointer;
      }
      .venue-stand--draggable { cursor: grab; }
      .venue-stand--draggable:active { cursor: grabbing; }
      .venue-dot {
        width: 44px; height: 44px;
        display: flex; align-items: center; justify-content: center;
        font-size: 22px;
        background: #fff;
        border: 2.5px solid var(--c, #2563eb);
        border-radius: 50%;
        box-shadow: 0 2px 6px rgba(0,0,0,.18);
      }
      .venue-label {
        font: 600 11px/1 ui-sans-serif, system-ui, sans-serif;
        color: #0f172a;
        background: rgba(255,255,255,.92);
        padding: 2px 6px;
        border-radius: 5px;
        white-space: nowrap;
        box-shadow: 0 1px 3px rgba(0,0,0,.12);
        max-width: 120px;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .venue-unplaced-badge {
        position: absolute;
        top: -4px; right: 10px;
        width: 10px; height: 10px;
        background: #f59e0b;
        border: 2px solid #fff;
        border-radius: 50%;
      }
      .venue-poi {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
      }
      .venue-poi-dot {
        width: 40px; height: 40px;
        display: flex; align-items: center; justify-content: center;
        font-size: 20px;
        background: #fff;
        border: 2px solid #94a3b8;
        border-radius: 10px;
        box-shadow: 0 2px 6px rgba(0,0,0,.16);
      }
      .venue-poi-label {
        font: 600 11px/1 ui-sans-serif, system-ui, sans-serif;
        color: #0f172a;
        background: rgba(255,255,255,.92);
        padding: 2px 6px;
        border-radius: 5px;
        white-space: nowrap;
        box-shadow: 0 1px 3px rgba(0,0,0,.12);
      }
      .poc-deco-wrap, .venue-deco-wrap { background: transparent; border: 0; }
      .poc-tree-deco, .venue-tree-deco {
        font-size: 26px;
        line-height: 1;
        filter: drop-shadow(0 2px 3px rgba(0,0,0,.25));
      }
      .poc-water-deco, .venue-water-deco {
        width: 68px; height: 40px;
        border-radius: 50%;
        background: radial-gradient(ellipse at center, #7dd3fc 0%, #0284c7 100%);
        border: 2px solid #ffffff88;
        box-shadow: 0 2px 8px rgba(2,132,199,.35);
      }
      .marker-icon {
        width: 12px !important;
        height: 12px !important;
        margin-left: -6px !important;
        margin-top: -6px !important;
        background: #fff;
        border: 2px solid #2563eb;
        border-radius: 50%;
        box-shadow: 0 1px 4px rgba(0,0,0,.35);
        cursor: grab;
      }
      .marker-icon:active { cursor: grabbing; }
    `}</style>
  );
}
