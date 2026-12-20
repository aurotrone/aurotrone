export type MatrixManagedDeviceInfo = {
  deviceId: string;
  displayName: string | null;
  current: boolean;
};

export function listStaleOMatrixDevices(
  devices: MatrixManagedDeviceInfo[],
): MatrixManagedDeviceInfo[] {
  return devices.filter(
    (device) => !device.current && device.displayName?.startsWith("Aurotrone ") === true,
  );
}
