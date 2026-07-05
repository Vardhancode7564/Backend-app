const { verifyToken } = require('../utils/token');
const { config } = require('../config');
const { pool } = require('../database/postgres');
const ApiError = require('../utils/apiError');

/**
 * Authentication middleware to verify JWT access tokens
*/
const auth=async(req,res,next)=>{
    try{
        const authHeader = req.headers['authorization'];
        if(!authHeader || !authHeader.startsWith('Bearer ')) {
            throw new ApiError(401, 'Please authenticate');
        }

        const token = authHeader.split(' ')[1];
        let decoded;
        try{
            decoded = verifyToken(token, config.jwt.secret);
        }catch(err){
            throw new ApiError(401, 'Invalid or expired access token');
        }

        // Check if the token exists in the database
        const query = `
            SELECT u.id, u.email, u.is_email_verified, r.name as role 
            FROM users u 
            JOIN roles r ON u.role_id = r.id 
            WHERE u.id = $1
        `;

        const result=await pool.query(query,[decoded.sub]);
        const user=result.rows[0];
        if(!user){
            throw new ApiError(401, 'User not found');
        }

        // Attach user information to request
        req.user={
            id: user.id,
            email: user.email,
            role: user.role,
            isEmailVerified: user.is_email_verified
        };
        next();
    }catch(error){
        next(error);
    }
}

module.exports=auth;  