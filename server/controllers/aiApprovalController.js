// Confirms or rejects authenticated AI task approval requests.

import { confirmTaskApproval } from "../security/approvalService.js";

const confirmAiTaskApproval = async (req, res) => {
  try {
    if (req.body && Object.keys(req.body).length > 0) {
      return res.status(400).json({
        success: false,
        message: "This confirmation endpoint does not accept a request body.",
      });
    }

    const result = await confirmTaskApproval(
      req.params.approvalId,
      req.user.id,
    );

    return res.status(200).json({
      success: true,
      message: "Task created after approval.",
      task: result.task,
    });
  } catch (error) {
    const statusByCode = {
      INVALID_APPROVAL: 400,
      APPROVAL_USER_MISMATCH: 403,
      APPROVAL_REUSED: 409,
      APPROVAL_EXPIRED: 410,
      INVALID_TASK_PROPOSAL: 400,
    };
    const status = statusByCode[error.code] || 500;

    if (status === 500) {
      console.error("AI task approval confirmation failed.");
    }

    return res.status(status).json({
      success: false,
      message:
        statusByCode[error.code]
          ? error.message
          : "Unable to confirm the task approval.",
    });
  }
};

export { confirmAiTaskApproval };
