const pool = require("../config/db");
const paystack = require("../config/paystack");
const {
  addMemberToProject,
  findMembersByProject,
  updateMemberDetails,
  updatePercentage,
  findMembersWithUserDetails,
} = require("../repositories/member.repository");
const {lockProject} = require("../repositories/project.repository");
const { findUserByEmail } = require("../repositories/user.repository");
const { requireOwner, projectEditable, requireMember } = require("../utils/helperFunctions");

const addCollaborator = async ({ projectId, requesterId, memberData }) => {
  const memberUser = await findUserByEmail(memberData.email);
  if (!memberUser) {
    const memberError = new Error("No user found with that email");
    memberError.statusCode = 404;
    throw memberError;
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    await lockProject(projectId, client)

    await requireOwner(projectId, requesterId, client);
    await projectEditable(projectId, client);
    

    const existingMembers = await findMembersByProject(projectId, client);
    const currentTotal = existingMembers.reduce(
      (sum, m) => sum + Number(m.percentage),
      0,
    );

    const newTotal = currentTotal + memberData.percentage;
    if (Math.round(newTotal * 100) > 10000) {
      const error = new Error(
        `The total would be ${newTotal.toFixed(2)}%, it cannot go above 100, you have ${(100 - currentTotal).toFixed(2)}% left`,
      );
      error.statusCode = 400;
      throw error;
    }

    const member = await addMemberToProject({
      projectId,
      userId: memberUser.id,
      percentage: memberData.percentage,
      bankName: memberData.bank_name,
      bankCode: memberData.bank_code,
      accountNumber: memberData.account_number,
      country: memberData.country,
    }, client);

    await client.query("COMMIT");
    return member;
  } catch (err) {
    await client.query("ROLLBACK");
    if (err.code === "23503") {
      const fkError = new Error("Invalid country code");
      fkError.statusCode = 400;
      throw fkError;
    }
    if (err.code === "23505") {
      const duplicateError = new Error(
        "This user is already a member of this project",
      );
      duplicateError.statusCode = 409;
      throw duplicateError;
    }
    throw err;
  } finally {
    client.release();
  }
};

const getMembers = async ({ projectId, requesterId }) => {
  const members = await findMembersWithUserDetails(projectId);
  const requesterPresent = members.find((m) => m.user_id === requesterId);
  if (!requesterPresent) {
    const error = new Error("You are not a member of this project");
    error.statusCode = 403;
    throw error;
  }
  const requesterIsOnwer = requesterPresent.role === "owner";
  return members.map((m) => {
    const canSeeFull = m.user_id === requesterId || requesterIsOnwer;
    if (canSeeFull || !m.account_number) return m;
    const lastFour = m.account_number.slice(-4);
    const maskedAccNum = lastFour.padStart(m.account_number.length, "*");

    return { ...m, account_number: maskedAccNum };
  });
};

const updateOwnMembership = async ({ projectId, requesterId, data }) => {
  try {
    await requireMember(projectId, requesterId);
    const {account_number, bank_code, bank_name, country} = data;

    // Will come back to this later
    // const resolveAccNum = await paystack.get(`/bank/resolve?account_number=${account_number}&bank_code=${bank_code}`);
    
    const transferRecipient = await paystack.post('/transferrecipient', {
      type: 'nuban',
      name: resolveAccNum.data.data.account_name,
      account_number,
      bank_code,
      currency: 'NGN'
    })

     const updatedMember = await updateMemberDetails({
      projectId,
      userId: requesterId,
      bankName: bank_name,
      bankCode: bank_code,
      accountNumber: account_number,
      country,
      recipientCode: transferRecipient.data.data.recipient_code
    });
    if (!updatedMember) {
      const memberError = new Error("You are not a member of this project");
      memberError.statusCode = 403;
      throw memberError;
    }
    return updatedMember;
  } catch (err) {
    console.error("Paystack error:", err.response?.data || err.message);
    if(err.statusCode) {
      throw err;
    }

    if(err.response?.status === 422 || err.response?.status === 400) {
      const error = new Error("Failed to resolve account details, please check the account number and bank code");
      error.statusCode = err.response.status;
      throw error;
    }

    if (err.code === "23503") {
      const fkError = new Error("Invalid country code");
      fkError.statusCode = 400;
      throw fkError;
    }

      const error = new Error("Paystack service is currently unavailable, please try again later");
      error.statusCode = 503;
      throw error;
  }
};

const updateMemberPercentage = async ({
  projectId,
  requesterId,
  targetUserId,
  percentage,
}) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await lockProject(projectId, client)
    await requireOwner(projectId, requesterId, client);
    await projectEditable(projectId, client);

    const members = await findMembersByProject(projectId, client);
    const target = members.find((m) => m.user_id === targetUserId);
    if (!target) {
      const error = new Error("Target member not found");
      error.statusCode = 404;
      throw error;
    }

    const othersTotal = members
      .filter((m) => m.user_id !== targetUserId)
      .reduce((sum, m) => sum + Number(m.percentage), 0);

    const newTotal = percentage + othersTotal;
    if (Math.round(newTotal * 100) > 10000) {
      const error = new Error(
        `The total would be ${newTotal}%, it cannot go above 100, you have ${(100 - othersTotal).toFixed(2)}% left`,
      );
      error.statusCode = 400;
      throw error;
    }

    const updatedPercentage = await updatePercentage({
      projectId,
      userId: targetUserId,
      percentage,
    }, client);

    await client.query("COMMIT");
    return updatedPercentage;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
};

module.exports = {
  addCollaborator,
  getMembers,
  updateOwnMembership,
  updateMemberPercentage,
};
