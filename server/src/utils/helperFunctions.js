const pool = require("../config/db");
const { findMembersByProject } = require("../repositories/member.repository");
const { findLinkByProject } = require("../repositories/paymentLink.repository");
const { findProjectById } = require("../repositories/project.repository");

const requireOwner = async (projectId, requesterId, client = pool) => {
  const project = await findProjectById(projectId, client);
  if (!project) {
    const err = new Error("Project not found");
    err.statusCode = 404;
    throw err;
  }
  if (project.owner_id !== requesterId) {
    const err = new Error("Only the project owner can do this");
    err.statusCode = 403;
    throw err;
  }
  return project;
};

const requireMember = async (projectId, requesterId, client = pool) => {
  const members = await findMembersByProject(projectId, client);
  const memberPresent = members.find((m) => m.user_id === requesterId);
  if (!memberPresent) {
    const error = new Error("You are not a member of this project");
    error.statusCode = 403;
    throw error;
  }
  return members;
};

const assertProjectPayable = async (projectId, client = pool) => {
  const members = await findMembersByProject(projectId, client);
  if (members.length === 0) {
    const error = new Error("Project has no members");
    error.statusCode = 400;
    throw error;
  }

  const memberHasZeroPercentage = members.some(
    (m) => Number(m.percentage) <= 0,
  );
  if (memberHasZeroPercentage) {
    const error = new Error(
      "All members must have a percentage greater than zero",
    );
    error.statusCode = 400;
    throw error;
  }

  const total = members.reduce((sum, m) => sum + Number(m.percentage), 0);
  if (Math.round(total * 100) !== 10000) {
    const error = new Error(
      `Percentages must total exactly 100 (currently ${total})`,
    );
    error.statusCode = 400;
    throw error;
  }

  const memberHasMissingBank = members.some(
    (m) => !m.bank_name || !m.bank_code || !m.account_number || !m.country,
  );
  if (memberHasMissingBank) {
    const error = new Error("All member must have complete bank details");
    error.statusCode = 400;
    throw error;
  }

  const memberHasNoRecipientCode = members.some((m) => !m.recipient_code);
  if (memberHasNoRecipientCode) {
    const error = new Error("All members must have a recipient code");
    error.statusCode = 400;
    throw error;
  }

  return members;
};

const calculateSplits = (amountKobo, members) => {
  if (amountKobo <= 0) {
    const error = new Error("Amount must be greater than zero");
    error.statusCode = 400;
    throw error;
  }

  const splits = members.map((m) => {
    const pcHundredths = Math.round(Number(m.percentage) * 100);
    return {
      userId: m.user_id,
      percentage: Number(m.percentage),
      bankName: m.bank_name,
      bankCode: m.bank_code,
      accountNumber: m.account_number,
      country: m.country,
      recipientCode: m.recipient_code,
      shareKobo: Math.floor((amountKobo * pcHundredths) / 10000),
    };
  });

  const total = splits.reduce((s, x) => s + x.shareKobo, 0);
  const leftover = amountKobo - total;

  if (leftover > 0) {
    // Assign residual to owner (role='owner')
    const owner = splits.find((s) => {
      const member = members.find((m) => m.user_id === s.userId);
      return member.role === "owner";
    });
    if(!owner) {
      const error = new Error("owner not found");
      error.statusCode = 404;
      throw error;
    }
    if (owner)
      owner.shareKobo += leftover;
  }

  return splits.map((s) => {
    const { shareKobo, ...rest } = s;
    return {
      ...rest,
      amount: shareKobo / 100,
    };
  });
};

const projectEditable = async (projectId, client = pool) => {
  const project = await findProjectById(projectId, client);
  const link = await findLinkByProject(projectId, client);
  if (project.status === "archived" || link) {
    const error = new Error("Project cannot be edited");
    error.statusCode = 409;
    throw error;
  }
};

const generateUrl = (token) => {
  return `${process.env.CLIENT_BASE_URL}/pay/${token}`;
};

module.exports = {
  requireOwner,
  assertProjectPayable,
  calculateSplits,
  projectEditable,
  generateUrl,
  requireMember,
};
