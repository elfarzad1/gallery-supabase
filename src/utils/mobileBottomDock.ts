export interface MobileDockAction {
  id: string;
  label: string;
  subLabel?: string;
  loading?: boolean;
  disabled?: boolean;
  progress?: number | null;
  variant?: 'ar' | 'camera';
  onClick: () => void;
}

type DockListener = (action: MobileDockAction | null) => void;

let currentDockAction: MobileDockAction | null = null;
const dockListeners = new Set<DockListener>();

export function setMobileDockAction(action: MobileDockAction | null) {
  currentDockAction = action;
  dockListeners.forEach((listener) => listener(currentDockAction));
}

export function getMobileDockAction(): MobileDockAction | null {
  return currentDockAction;
}

export function subscribeMobileDockAction(listener: DockListener): () => void {
  dockListeners.add(listener);
  listener(currentDockAction);
  return () => {
    dockListeners.delete(listener);
  };
}
