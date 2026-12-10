const paystack = require("../config/paystack");

const resolveAccountNumber = async (accountNumber, bankCode) => {
  try {
    const response = await paystack.get(`/bank/resolve`, {
      params: {
        account_number: accountNumber,
        bank_code: bankCode
      }
    })
    return response.data;
  } catch (err) {
    const paystackError = new Error(err.response?.data?.message || "Failed to resolve account number");
    paystackError.rawResponse = err.response?.data || null;
    paystackError.statusCode = err.response?.status || 502;
    throw paystackError;
  }
}

module.exports = {resolveAccountNumber}