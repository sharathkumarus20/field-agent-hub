import { apiRequest } from "@/api/client";
import type { Branch, BranchInput, Employee, EmployeeInput } from "@/types";

export function listBranches(): Promise<Branch[]> {
  return apiRequest<Branch[]>("/branches");
}

export function createBranch(input: BranchInput): Promise<Branch> {
  return apiRequest<Branch>("/branches", { method: "POST", body: input });
}

export function listEmployees(): Promise<Employee[]> {
  return apiRequest<Employee[]>("/employees");
}

export function createEmployee(input: EmployeeInput): Promise<Employee> {
  return apiRequest<Employee>("/employees", { method: "POST", body: input });
}

export function getEmployee(employeeId: string): Promise<Employee> {
  return apiRequest<Employee>(`/employees/${employeeId}`);
}
