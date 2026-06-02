export type AbiInputParam = {
  name: string;
  type: string;
};

export type ContractFunctionSchema = {
  name: string;
  stateMutability: "view" | "pure" | "nonpayable" | "payable";
  inputs: AbiInputParam[];
  outputs: AbiInputParam[];
};

export type TxStatus =
  | "idle"
  | "signature"
  | "submitted"
  | "confirming"
  | "success"
  | "failed";

export type ReadResult = {
  functionName: string;
  value: string;
  error?: string;
};
