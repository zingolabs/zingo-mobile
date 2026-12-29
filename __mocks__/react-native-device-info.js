export const getSystemName = jest.fn(() => 'Mocked System Name');
export const getSystemVersion = jest.fn(() => 'Mocked System Version');
export const getManufacturer = jest.fn(() => 'Mocked Manufacturer');
export const getModel = jest.fn(() => 'Mocked Model');
export const getVersion = jest.fn(() => '2.0.19');
export const getBuildNumber = jest.fn(() => '307');
export const getApplicationName = jest.fn(() => 'Zingo');
export const getBundleId = jest.fn(() => 'org.ZingoLabs.Zingo');
export const getInstallerPackageName = jest.fn(
  async () => 'com.android.vending',
);
