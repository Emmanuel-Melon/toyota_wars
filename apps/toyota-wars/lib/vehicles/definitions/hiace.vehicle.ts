import { SHARED_VEHICLE_FRAME } from "./shared.vehicle";
import type { VehicleModel } from "../vehicle.types";

export const hiaceVehicle: VehicleModel = {
  id: "hiace",
  label: "Hiace",
  description:
    "Support truck with a 12-tube Type 63 rocket launcher built for rapid HE salvos.",
  body: "pickup",
  platform: "support",
  weapon: "type63",
  frame: SHARED_VEHICLE_FRAME,
};
